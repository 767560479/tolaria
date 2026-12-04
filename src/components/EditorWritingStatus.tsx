import { useEffect, useId, useState } from 'react'
import { translate, type AppLocale } from '../lib/i18n'
import { countWritingText, markdownWritingText, type WritingStatistics } from '../utils/writingStatistics'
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
function sourceText(content: string, plainText: boolean): string {
  return plainText ? content : markdownWritingText(content)
}
export function EditorWritingStatus({ path, content, editor, ready, rawMode, plainText = false, rootRef, locale = 'en' }: Props) {
  const summaryId = useId()
  const [open, setOpen] = useState(false)
  const [counts, setCounts] = useState<Counts>(() => ({ full: countWritingText(sourceText(content, plainText)), selected: null }))
  useEffect(() => {
    let frame = 0
    const root = rootRef?.current
    const update = () => {
      frame = 0
      let full = sourceText(content, plainText)
      let selected: string | null = null
      const raw = rawMode && root ? getRawEditorView(root) : null
      if (raw) {
        const text = raw.state.doc.toString()
        const { anchor, head } = raw.state.selection.main
        full = sourceText(text, plainText)
        if (anchor !== head) selected = sourceText(text.slice(Math.min(anchor, head), Math.max(anchor, head)), plainText)
      } else if (!rawMode && !plainText && ready && editor?.state) {
        const { doc, selection } = editor.state
        full = doc.textBetween(0, doc.content.size, '\n')
        if (selection.from !== selection.to) selected = doc.textBetween(selection.from, selection.to, '\n')
      } else if (root) {
        const selection = document.getSelection()
        if (selection && !selection.isCollapsed && selection.anchorNode && selection.focusNode && root.contains(selection.anchorNode) && root.contains(selection.focusNode)) selected = selection.toString()
      }
      setCounts({ full: countWritingText(full), selected: selected === null ? null : countWritingText(selected) })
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
