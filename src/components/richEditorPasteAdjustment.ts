import { trackEvent } from '../lib/telemetry'
import { parseEditorMarkdownSlice, type MarkdownSliceEditor } from './editorMarkdownSlice'
import { DOMParser, type Node as ProseMirrorNode, type Slice } from '@tiptap/pm/model'
import { closeHistory } from '@tiptap/pm/history'
import type { Transaction } from '@tiptap/pm/state'
import type { BlockNoteEditor } from '@blocknote/core'
type Editor = BlockNoteEditor['_tiptapEditor']

export type PasteAdjustment = { adjust: (mode: 'structure' | 'plain' | 'markdown') => void; retry: (() => Promise<void>) | null }
type RuntimeEditor = {
  _tiptapEditor: Editor
  tryParseMarkdownToBlocks: (markdown: string) => unknown
  blocksToHTMLLossy: (blocks: never) => string
}
type Store = { current: PasteAdjustment | null; listeners: Set<() => void>; importing?: boolean }
const stores = new WeakMap<object, Store>()
function store(editor: object): Store {
  let value = stores.get(editor)
  if (!value) { value = { current: null, listeners: new Set() }; stores.set(editor, value) }
  return value
}
export function pasteAdjustmentState(editor: object) { return store(editor).current }
export function subscribePasteAdjustment(editor: object, listener: () => void) {
  store(editor).listeners.add(listener)
  return () => { store(editor).listeners.delete(listener) }
}
function publish(editor: object, value: PasteAdjustment | null) {
  const state = store(editor)
  state.current = value
  state.listeners.forEach(listener => listener())
}
export function clearPasteAdjustment(editor: object) { publish(editor, null) }
export function beginPasteAdjustment(editor: object, text: string, valid: () => boolean) {
  const runtime = editor as Partial<RuntimeEditor>
  const tiptap = runtime._tiptapEditor
  if (!tiptap) return () => undefined
  const before = tiptap.state.doc
  const selection = tiptap.state.selection
  let from = selection.from
  let to = selection.to
  const capture = ({ transaction }: { transaction: Transaction }) => {
    from = transaction.mapping.map(from, -1)
    to = transaction.mapping.map(to, 1)
  }
  tiptap.on('transaction', capture)
  let completed = false
  return () => {
    if (completed) return
    completed = true
    tiptap.off('transaction', capture)
    const after = tiptap.state.doc
    if (before.eq(after) || from > to || from < 0 || to > after.content.size) return
    let expected: ProseMirrorNode = after
    const original = after.slice(from, to)
    let own = false
    const invalidate = () => {
      if (store(editor).importing) { expected = tiptap.state.doc; return }
      if (!own && !tiptap.state.doc.eq(expected)) dispose()
    }
    const dispose = () => {
      tiptap.off('transaction', invalidate)
      clearTimeout(timer)
      if (store(editor).current?.adjust === session.adjust) clearPasteAdjustment(editor)
    }
    const parse = (mode: 'plain' | 'markdown'): Slice => {
      const host = document.createElement('div')
      if (mode === 'plain') {
        for (const line of text.split('\n')) {
          const paragraph = document.createElement('p')
          paragraph.textContent = line
          host.append(paragraph)
        }
      } else {
        return parseEditorMarkdownSlice(editor as MarkdownSliceEditor, text)
      }
      return DOMParser.fromSchema(tiptap.schema).parseSlice(host)
    }
    const session: PasteAdjustment = {
      retry: null,
      adjust(mode) {
        if (!valid() || !tiptap.state.doc.eq(expected)) { dispose(); return }
        const slice = mode === 'structure' ? original : parse(mode)
        own = true
        try {
          // Explicit history boundary makes each adjustment exactly one undo action.
          const transaction = closeHistory(tiptap.state.tr).replace(from, to, slice)
          tiptap.view.dispatch(transaction)
          from = transaction.mapping.map(from, -1)
          to = transaction.mapping.map(to, 1)
          expected = tiptap.state.doc
          tiptap.view.dispatch(closeHistory(tiptap.state.tr).setMeta('addToHistory', false))
          trackEvent('editor_paste_adjusted', { adjustment_count: 1 })
        } finally { own = false }
      },
    }
    const timer = setTimeout(dispose, 15000)
    tiptap.on('transaction', invalidate)
    publish(editor, session)
  }
}
export function setPasteRetry(editor: object, retry: (() => Promise<void>) | null) {
  const state = store(editor).current
  if (state) publish(editor, { ...state, retry })
}

export function applyPasteImport(editor: object, apply: () => void) {
  store(editor).importing = true
  try { apply() } finally { store(editor).importing = false }
}
