import { useEffect, useId, useRef, useState } from 'react'
import { translate, type AppLocale } from '../lib/i18n'
import type { WritingStatistics } from '../utils/writingStatistics'
import { countWritingTextAsync } from '../utils/writingStatisticsCounter'
import { getRawEditorView } from './editorModePosition'
import { Button } from './ui/button'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import { WritingStatusPortal } from './WritingStatusPortal'
interface WritingEditor {
  state?: { doc: { content: { size: number }; textBetween: (from: number, to: number, separator?: string) => string }; selection: { from: number; to: number } }
  on?: (event: 'transaction' | 'selectionUpdate', callback: () => void) => unknown
  off?: (event: 'transaction' | 'selectionUpdate', callback: () => void) => unknown
}
interface Props {
  path: string
  content: string
  editor?: WritingEditor
  ready: boolean
  rawMode: boolean
  plainText?: boolean
  rootRef?: React.RefObject<HTMLElement | null>
  locale?: AppLocale
}
interface Counts { full: WritingStatistics; selected: WritingStatistics | null }
interface WritingSource {
  document: object | string
  markdown: boolean
  fullText: () => string
  selectionKey: string
  selectedText: () => string | null
}
const EMPTY_COUNTS: WritingStatistics = { characters: 0, han: 0, words: 0 }
const COUNT_IDLE_MS = 200
function writingSource({ content, editor, ready, rawMode, plainText, root }: Omit<Props, 'path' | 'rootRef'> & { root?: HTMLElement | null }): WritingSource {
  const raw = rawMode && root ? getRawEditorView(root) : null
  if (raw) {
    const { anchor, head } = raw.state.selection.main
    return {
      document: raw.state.doc,
      markdown: !plainText,
      fullText: () => raw.state.doc.toString(),
      selectionKey: `${anchor}:${head}`,
      selectedText: () => anchor === head ? null : raw.state.doc.sliceString(Math.min(anchor, head), Math.max(anchor, head)),
    }
  }
  if (!rawMode && !plainText && ready && editor?.state) {
    const { doc, selection } = editor.state
    return {
      document: doc,
      markdown: false,
      fullText: () => doc.textBetween(0, doc.content.size, '\n'),
      selectionKey: `${selection.from}:${selection.to}`,
      selectedText: () => selection.from === selection.to ? null : doc.textBetween(selection.from, selection.to, '\n'),
    }
  }
  const selection = document.getSelection()
  const selected = selection && !selection.isCollapsed && selection.anchorNode && selection.focusNode && root?.contains(selection.anchorNode) && root.contains(selection.focusNode) ? selection.toString() : null
  return { document: content, markdown: !plainText, fullText: () => content, selectionKey: selected ?? '', selectedText: () => selected }
}
export function EditorWritingStatus({ path, content, editor, ready, rawMode, plainText = false, rootRef, locale = 'en' }: Props) {
  const summaryId = useId()
  const [open, setOpen] = useState(false)
  const [counts, setCounts] = useState<Counts>({ full: EMPTY_COUNTS, selected: null })
  const countedDocument = useRef<{ path: string; document: object | string; markdown: boolean } | null>(null)
  useEffect(() => {
    let frame = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    let observedDocument = countedDocument.current?.path === path ? countedDocument.current : null
    let selectionDocument: object | string | null = null
    let selectionKey = ''
    let fullJob: AbortController | undefined
    let selectionJob: AbortController | undefined
    let active = true
    const root = rootRef?.current
    const update = () => {
      frame = 0
      const source = writingSource({ content, editor, ready, rawMode, plainText, root })
      if (source.document !== observedDocument?.document || source.markdown !== observedDocument.markdown) {
        observedDocument = { path, document: source.document, markdown: source.markdown }
        fullJob?.abort()
        clearTimeout(timer)
        const job = new AbortController()
        fullJob = job
        timer = setTimeout(() => {
          void countWritingTextAsync(source.fullText(), source.markdown, job.signal).then(full => {
            if (!active || job.signal.aborted || !full) return
            countedDocument.current = { path, document: source.document, markdown: source.markdown }
            setCounts(previous => ({ ...previous, full }))
          })
        }, COUNT_IDLE_MS)
      }
      if (selectionDocument === source.document && selectionKey === source.selectionKey) return
      selectionDocument = source.document
      selectionKey = source.selectionKey
      selectionJob?.abort()
      const selected = source.selectedText()
      if (selected === null) {
        setCounts(previous => previous.selected === null ? previous : { ...previous, selected: null })
        return
      }
      const job = new AbortController()
      selectionJob = job
      void countWritingTextAsync(selected, source.markdown, job.signal).then(statistics => {
        if (active && !job.signal.aborted && statistics) setCounts(previous => ({ ...previous, selected: statistics }))
      })
    }
    const schedule = () => {
      if (frame) return
      frame = requestAnimationFrame(update)
    }
    schedule()
    editor?.on?.('transaction', schedule)
    editor?.on?.('selectionUpdate', schedule)
    document.addEventListener('selectionchange', schedule)
    for (const event of ['input', 'keyup', 'pointerup']) root?.addEventListener(event, schedule)
    const observer = new MutationObserver(schedule)
    if (root) observer.observe(root, { childList: true, characterData: true, subtree: true })
    return () => {
      active = false
      clearTimeout(timer)
      fullJob?.abort()
      selectionJob?.abort()
      if (frame) cancelAnimationFrame(frame)
      editor?.off?.('transaction', schedule)
      editor?.off?.('selectionUpdate', schedule)
      document.removeEventListener('selectionchange', schedule)
      for (const event of ['input', 'keyup', 'pointerup']) root?.removeEventListener(event, schedule)
      observer.disconnect()
    }
  }, [path, content, editor, ready, rawMode, plainText, rootRef])
  const format = (statistics: WritingStatistics) => translate(locale, 'editor.statistics.counts', { ...statistics })
  const total = counts.full.han + counts.full.words
  const selected = counts.selected ? counts.selected.han + counts.selected.words : null
  const number = new Intl.NumberFormat(locale)
  const count = selected === null ? number.format(total) : `${number.format(selected)} / ${number.format(total)}`
  const summary = translate(locale, total === 1 ? 'editor.statistics.compactOne' : 'editor.statistics.compact', { count })
  return <WritingStatusPortal>
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="xs" className="h-6 max-w-full rounded-sm px-1 text-xs font-normal tabular-nums text-muted-foreground" aria-label={translate(locale, 'editor.statistics.title')} aria-describedby={summaryId}>
          <span id={summaryId} role="status" aria-live="off" className="truncate">{summary}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" align="end" aria-label={translate(locale, 'editor.statistics.title')} onEscapeKeyDown={() => setOpen(false)} className="w-auto max-w-[calc(100vw-16px)] space-y-2 text-xs">
        <p className="font-medium">{translate(locale, 'editor.statistics.title')}</p>
        <p>{translate(locale, 'editor.statistics.note')}: {format(counts.full)}</p>
        {counts.selected && <p>{translate(locale, 'editor.statistics.selection')}: {format(counts.selected)}</p>}
      </PopoverContent>
    </Popover>
  </WritingStatusPortal>
}
