import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { MarkdownSliceEditor } from './editorMarkdownSlice'
import { parseEditorMarkdownSlice } from './editorMarkdownSlice'
import { closeHistory } from '@tiptap/pm/history'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Textarea } from './ui/textarea'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog'
import { requestSelectionAi, loadSelectionAiSettings, type SelectionAiAction } from '../utils/selectionAi'
import { areAiFeaturesEnabled } from '../lib/aiFeatures'
import { trackEvent } from '../lib/telemetry'
import { translate as t, type AppLocale } from '../lib/i18n'
const Start = createContext<(() => void) | null>(null)
export function SelectionAiButton({ locale = 'en' }: { locale?: AppLocale }) {
  const start = useContext(Start)
  return <Button size="sm" variant="ghost" onMouseDown={event => event.preventDefault()} onClick={() => start?.()}>{t(locale, 'selectionAi.title')}</Button>
}
type Props = { editor: MarkdownSliceEditor; identity: string; locale?: AppLocale; children: ReactNode }
export function SelectionAiController(props: Props) {
  const [owner, setOwner] = useState(() => ({ editor: props.editor, identity: props.identity, generation: 0 }))
  if (owner.editor !== props.editor || owner.identity !== props.identity) {
    setOwner({ editor: props.editor, identity: props.identity, generation: owner.generation + 1 })
    return null
  }
  return <SelectionAiSession key={owner.generation} {...props} />
}
function SelectionAiSession({ editor, identity, locale = 'en', children }: Props) {
  const [open, setOpen] = useState(false)
  const [source, setSource] = useState('')
  const [output, setOutput] = useState('')
  const [language, setLanguage] = useState('')
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error' | 'stale' | 'unsupported'>('idle')
  const generation = useRef(0)
  const abort = useRef<AbortController | null>(null)
  const snapshot = useRef<{ from: number; to: number; doc: typeof editor._tiptapEditor.state.doc } | null>(null)
  const stop = () => { generation.current++; abort.current?.abort() }
  useEffect(() => {
    const changed = ({ transaction }: { transaction: { docChanged: boolean } }) => {
      if (transaction.docChanged) { generation.current++; abort.current?.abort(); snapshot.current = null; setStatus('stale') }
    }
    const dispose = () => { generation.current++; abort.current?.abort(); snapshot.current = null }
    const tiptap = editor._tiptapEditor
    tiptap.on('transaction', changed)
    return () => { tiptap.off('transaction', changed); dispose() }
  }, [editor, identity])
  const start = () => {
    stop(); setOutput(''); setOpen(true)
    const { doc, selection } = editor._tiptapEditor.state
    const selectedText = doc.textBetween(selection.from, selection.to, '\n')
    let supported = !selection.empty && !!selectedText.trim() && editor._tiptapEditor.isEditable
    doc.nodesBetween(selection.from, selection.to, node => { if ((node.isAtom && !node.isText) || node.type.name.includes('table')) supported = false })
    if (!supported) { snapshot.current = null; setSource(''); setStatus('unsupported'); return }
    snapshot.current = { from: selection.from, to: selection.to, doc }
    setSource(selectedText); setStatus('idle')
  }
  const run = async (action: SelectionAiAction) => {
    if (!snapshot.current) return
    stop(); const ticket = generation.current; const controller = new AbortController(); abort.current = controller
    setOutput(''); setStatus('loading')
    trackEvent('editor_selection_ai', { action, outcome: 'requested', selection_count: source.length })
    const active = () => generation.current === ticket && !controller.signal.aborted
    try {
      await requestSelectionAi({ action, text: source, targetLanguage: language, signal: controller.signal,
        onText: text => { if (active()) setOutput(value => value + text) },
        onError: () => { if (active()) setStatus('error') },
        onDone: () => { if (active()) setStatus('ready') },
      })
    } catch { if (active()) setStatus('error') }
  }
  const apply = async (mode: 'replace' | 'insert') => {
    const current = snapshot.current; const ticket = generation.current
    if (!current || !output.trim() || status !== 'ready') return
    const active = () => ticket === generation.current && snapshot.current === current
    try {
      const settings = await loadSelectionAiSettings()
      if (!active()) return
      const tiptap = editor._tiptapEditor
      if (!areAiFeaturesEnabled(settings) || tiptap.isDestroyed || !tiptap.isEditable || !current.doc.eq(tiptap.state.doc)) { setStatus('stale'); return }
      const slice = parseEditorMarkdownSlice(editor, output)
      let from = current.from; let to = current.to
      if (mode === 'insert') {
        let selectedTextEnd = current.from
        current.doc.nodesBetween(current.from, current.to, (node, pos) => {
          if (node.isText && Math.min(current.to, pos + node.nodeSize) > Math.max(current.from, pos)) selectedTextEnd = Math.min(current.to, pos + node.nodeSize)
        })
        const resolved = tiptap.state.doc.resolve(selectedTextEnd)
        let depth = resolved.depth
        while (depth > 0 && resolved.node(depth).type.name !== 'blockContainer') depth--
        if (depth === 0) { setStatus('unsupported'); return }
        from = resolved.after(depth); to = from
      }
      tiptap.view.dispatch(closeHistory(tiptap.state.tr).replace(from, to, slice))
      tiptap.view.dispatch(closeHistory(tiptap.state.tr))
      trackEvent('editor_selection_ai', { outcome: mode, output_count: output.length })
      stop(); setOpen(false)
    } catch { if (active()) setStatus('error') }
  }
  return <Start.Provider value={start}>{children}<Dialog open={open} onOpenChange={value => { if (!value) stop(); setOpen(value) }}><DialogContent>
    <DialogTitle>{t(locale, 'selectionAi.title')}</DialogTitle><DialogDescription>{t(locale, 'selectionAi.description')}</DialogDescription>
    <div className="flex flex-wrap gap-2">{(['rewrite', 'shorten', 'expand', 'translate'] as const).map(action => <Button key={action} variant="outline" disabled={(['loading', 'stale', 'unsupported'] as string[]).includes(status) || (action === 'translate' && !language.trim())} onClick={() => void run(action)}>{t(locale, `selectionAi.${action}`)}</Button>)}</div>
    <Input aria-label={t(locale, 'selectionAi.language')} placeholder={t(locale, 'selectionAi.language')} value={language} onChange={event => setLanguage(event.target.value)} />
    <Textarea aria-label={t(locale, 'selectionAi.before')} value={source} readOnly />
    <Textarea aria-label={t(locale, 'selectionAi.after')} value={output} onChange={event => setOutput(event.target.value)} disabled={status !== 'ready'} />
    <p role="status">{t(locale, `selectionAi.${status}`)}</p>
    <div className="flex gap-2"><Button disabled={status !== 'ready' || !output.trim()} onClick={() => void apply('replace')}>{t(locale, 'selectionAi.replace')}</Button><Button disabled={status !== 'ready' || !output.trim()} onClick={() => void apply('insert')}>{t(locale, 'selectionAi.insert')}</Button><Button variant="outline" onClick={() => { stop(); setOpen(false) }}>{t(locale, 'selectionAi.cancel')}</Button></div>
  </DialogContent></Dialog></Start.Provider>
}
