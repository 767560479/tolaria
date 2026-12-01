import { useEffect, useMemo, useRef, useState } from 'react'
import type { BlockNoteEditor } from '@blocknote/core'
type Editor = BlockNoteEditor['_tiptapEditor']
import { Plugin, PluginKey, TextSelection, type Transaction } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { Node as PMNode } from '@tiptap/pm/model'
import { closeHistory } from '@tiptap/pm/history'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { translate, type AppLocale, type TranslationKey } from '../lib/i18n'
import type { RawEditorFindRequest } from './RawEditorFindBar'
import { findRichEditorMatches, replaceRichEditorMatches, type RichEditorFindScope } from './richEditorFind'
import { trackEvent } from '../lib/telemetry'
import { syncEditorFindAvailability } from '../utils/editorFindEvents'

const highlightKey = new PluginKey<DecorationSet>('richEditorFind')
type FindLabel = Extract<TranslationKey, `editor.find.${string}`> extends `editor.find.${infer Label}` ? Label : never
function createRichFindPlugin() {
  return new Plugin<DecorationSet>({
    key: highlightKey,
    state: {
      init: () => DecorationSet.empty,
      apply: (tr, value) => tr.getMeta(highlightKey) ?? value.map(tr.mapping, tr.doc),
    },
    props: { decorations: state => highlightKey.getState(state) },
  })
}

interface Props {
  editor: Editor
  path: string
  request?: RawEditorFindRequest | null
  readOnly?: boolean
  locale?: AppLocale
}

export function RichEditorFindBar({ editor, path, request, readOnly = false, locale = 'en' }: Props) {
  const [openPath, setOpenPath] = useState<string | null>(null)
  const open = openPath === path
  const lastOpenedPath = useRef<string | null>(null)
  const [query, setQuery] = useState('')
  const [replacement, setReplacement] = useState('')
  const [replaceOpen, setReplaceOpen] = useState(false)
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [regex, setRegex] = useState(false)
  const [selectionOnly, setSelectionOnly] = useState(false)
  const [scope, setScope] = useState<RichEditorFindScope | undefined>(undefined)
  const input = useRef<HTMLInputElement>(null)
  const [doc, setDoc] = useState<PMNode | null>(null)
  const [index, setIndex] = useState(0)
  const options = { caseSensitive, regex }
  const result = useMemo(() => open && doc ? findRichEditorMatches(doc, query, { caseSensitive, regex }, selectionOnly ? scope : undefined) : { matches: [], error: null }, [open, doc, query, caseSensitive, regex, selectionOnly, scope])
  const active = Math.min(index, Math.max(0, result.matches.length - 1))
  const t = (key: FindLabel) => translate(locale, `editor.find.${key}`)

  useEffect(() => () => { requestAnimationFrame(syncEditorFindAvailability) }, [])

  useEffect(() => {
    if (!open || editor.isDestroyed) return
    editor.registerPlugin(createRichFindPlugin())
    const update = ({ transaction }: { transaction: Transaction }) => {
      if (!transaction.docChanged) return
      setScope(current => current ? { from: transaction.mapping.map(current.from, -1), to: transaction.mapping.map(current.to, 1) } : undefined)
      setDoc(editor.state.doc)
    }
    editor.on('transaction', update)
    return () => { editor.off('transaction', update); if (!editor.isDestroyed) editor.unregisterPlugin('richEditorFind') }
  }, [editor, open])

  useEffect(() => {
    if (!request || request.path !== path || editor.isDestroyed) return
    const { from, to } = editor.state.selection
    const frame = requestAnimationFrame(() => {
    if (editor.isDestroyed) return
    if (lastOpenedPath.current !== path) { setQuery(''); setReplacement('') }
    lastOpenedPath.current = path
    setScope(from < to ? { from, to } : undefined)
    setSelectionOnly(false)
    setDoc(editor.state.doc)
    setReplaceOpen(request.replace)
    setOpenPath(path)
    setIndex(0)
    trackEvent('editor_rich_find_opened')
    })
    return () => cancelAnimationFrame(frame)
  }, [editor, path, request])

  useEffect(() => {
    if (!open) return
    input.current?.focus()
    input.current?.select()
  }, [open, request])

  useEffect(() => {
    if (!open || !doc || editor.isDestroyed || editor.state.doc !== doc) return
    const decorations = result.matches.slice(0, 2_000).map((match, i) => Decoration.inline(match.from, match.to, { class: i === active ? 'bg-orange-300/70 text-foreground' : 'bg-yellow-200/60 text-foreground' }))
    if (active >= 2_000) {
      const match = result.matches[active]
      decorations.push(Decoration.inline(match.from, match.to, { class: 'bg-orange-300/70 text-foreground' }))
    }
    editor.view.dispatch(editor.state.tr.setMeta(highlightKey, DecorationSet.create(doc, decorations)).setMeta('addToHistory', false))
  }, [editor, result.matches, active, doc, open])

  function move(direction: number) {
    if (!doc || !result.matches.length || editor.state.doc !== doc) return
    const next = (active + direction + result.matches.length) % result.matches.length
    setIndex(next)
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(doc, result.matches[next].from, result.matches[next].to)).scrollIntoView().setMeta('addToHistory', false))
  }
  function replace(all: boolean) {
    if (readOnly || !editor.isEditable || editor.state.doc !== doc || !result.matches.length) return
    editor.view.dispatch(replaceRichEditorMatches(editor.state, all ? result.matches : [result.matches[active]], query, replacement, options))
    editor.view.dispatch(closeHistory(editor.state.tr).setMeta('addToHistory', false))
    trackEvent('editor_rich_replace_applied', { mode: all ? 'all' : 'current', count: all ? result.matches.length : 1 })
  }
  if (!open) return null
  return (
    <div className="flex flex-wrap items-center gap-1 border-b border-border bg-background px-3 py-2" data-editor-find-scope="true" role="search" onFocusCapture={syncEditorFindAvailability} onBlurCapture={() => requestAnimationFrame(syncEditorFindAvailability)} onKeyDown={event => {
      if (event.nativeEvent.isComposing || event.keyCode === 229) return
      if (event.key === 'Escape') { event.preventDefault(); setOpenPath(null); editor.view.focus() }
      if (event.key === 'Enter' && event.target instanceof HTMLInputElement) { event.preventDefault(); move(event.shiftKey ? -1 : 1) }
    }}>
      <Input ref={input} aria-label={t('findLabel')} className="h-7 w-40" value={query} onChange={event => { setQuery(event.target.value); setIndex(0) }} />
      <Button size="sm" variant="ghost" aria-label={t('matchCase')} aria-pressed={caseSensitive} onClick={() => setCaseSensitive(!caseSensitive)}>Aa</Button>
      <Button size="sm" variant="ghost" aria-label={t('regex')} aria-pressed={regex} onClick={() => setRegex(!regex)}>.*</Button>
      <Button size="sm" variant="ghost" disabled={!scope} aria-pressed={selectionOnly} onClick={() => setSelectionOnly(!selectionOnly)}>{t('selection')}</Button>
      <span className="text-xs" role="status">{result.error ? t(result.error === 'Invalid regex' ? 'invalidRegex' : 'regexMustMatchText') : result.matches.length ? translate(locale, 'editor.find.matchCount', { current: active + 1, total: result.matches.length }) : t('noMatches')}</span>
      <Button size="sm" variant="ghost" disabled={!result.matches.length} aria-label={t('previousMatch')} onClick={() => move(-1)}>&#8593;</Button>
      <Button size="sm" variant="ghost" disabled={!result.matches.length} aria-label={t('nextMatch')} onClick={() => move(1)}>&#8595;</Button>
      <Button size="sm" variant="ghost" onClick={() => setReplaceOpen(!replaceOpen)}>{t(replaceOpen ? 'hideReplace' : 'showReplace')}</Button>
      {replaceOpen && <>
        <Input aria-label={t('replaceLabel')} className="h-7 w-40" value={replacement} onChange={event => setReplacement(event.target.value)} />
        <Button size="sm" variant="ghost" disabled={readOnly || !editor.isEditable || !result.matches.length} onClick={() => replace(false)}>{t('replace')}</Button>
        <Button size="sm" variant="ghost" disabled={readOnly || !editor.isEditable || !result.matches.length} onClick={() => replace(true)}>{t('replaceAll')}</Button>
      </>}
      <Button size="sm" variant="ghost" aria-label={t('close')} onClick={() => { setOpenPath(null); editor.view.focus() }}>&#215;</Button>
    </div>
  )
}
