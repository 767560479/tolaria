import { useEffect, useRef, useState } from 'react'
import { translate, type AppLocale } from '../lib/i18n'
import { countWritingText, markdownWritingText, type WritingStatistics } from '../utils/writingStatistics'
import { getRawEditorView } from './editorModePosition'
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
  const localRoot = useRef<HTMLDivElement>(null)
  const [counts, setCounts] = useState<Counts>(() => ({ full: countWritingText(sourceText(content, plainText)), selected: null }))
  useEffect(() => {
    let frame = 0
    const root = rootRef?.current ?? localRoot.current?.closest('[data-editor-pane]')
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
  return <div ref={localRoot} role="status" aria-live="off" className="flex flex-wrap justify-end gap-x-4 border-t px-3 py-1 text-xs text-muted-foreground">
    <span>{translate(locale, 'editor.statistics.note')}: {format(counts.full)}</span>
    {counts.selected && <span>{translate(locale, 'editor.statistics.selection')}: {format(counts.selected)}</span>}
  </div>
}
