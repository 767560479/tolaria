import { BlockNoteEditor } from '@blocknote/core'
import { afterEach, expect, it } from 'vitest'
import { beginPasteAdjustment, pasteAdjustmentState, clearPasteAdjustment } from './richEditorPasteAdjustment'

const cleanups: Array<() => void> = []
afterEach(() => { cleanups.splice(0).forEach(cleanup => cleanup()) })
function mounted(content = 'before ') {
  const host = document.createElement('div')
  document.body.append(host)
  const editor = BlockNoteEditor.create({ initialContent: [{ type: 'paragraph', content }] })
  editor.mount(host)
  cleanups.push(() => { clearPasteAdjustment(editor); editor.unmount(); host.remove() })
  editor.setTextCursorPosition(editor.document[0], 'end')
  return editor
}
it.each([
  { from: 4, to: 4, expected: 'aaaa**a**' },
  { from: 0, to: 0, expected: '**a**aaaa' },
  { from: 1, to: 3, expected: 'a**a**a' },
])('adjusts repeated pasted text at the actual selection %j', ({ from, to, expected }) => {
  const editor = mounted('aaaa')
  let textStart = 0
  editor._tiptapEditor.state.doc.descendants((node, position) => { if (node.isText) textStart = position })
  editor._tiptapEditor.commands.setTextSelection({ from: textStart + from, to: textStart + to })
  const complete = beginPasteAdjustment(editor, '**a**', () => true)
  editor._tiptapEditor.view.dispatch(editor._tiptapEditor.state.tr.insertText('a'))
  expect(editor._tiptapEditor.state.doc.textContent).toBe(from === to ? 'aaaaa' : 'aaa')
  complete()
  const pasted = editor._tiptapEditor.state.doc.toJSON()
  pasteAdjustmentState(editor)?.adjust('plain')
  expect(editor._tiptapEditor.state.doc.textContent).toBe(expected)
  editor.undo()
  expect(editor._tiptapEditor.state.doc.toJSON()).toEqual(pasted)
})
it('adjusts the original range and undo restores exactly the pasted structure', () => {
  const editor = mounted()
  const complete = beginPasteAdjustment(editor, '**hello**', () => true)
  editor.insertInlineContent([{ type: 'text', text: 'hello', styles: { bold: true } }])
  complete()
  const original = editor._tiptapEditor.state.doc.toJSON()
  pasteAdjustmentState(editor)?.adjust('plain')
  expect(editor._tiptapEditor.state.doc.textContent).toContain('**hello**')
  editor.undo()
  expect(editor._tiptapEditor.state.doc.toJSON()).toEqual(original)
})
it('invalidates on conflicting edits and rejects a changed note identity', () => {
  const editor = mounted()
  let valid = true
  let complete = beginPasteAdjustment(editor, 'hello', () => valid)
  editor.insertInlineContent('hello')
  complete()
  valid = false
  pasteAdjustmentState(editor)?.adjust('plain')
  expect(pasteAdjustmentState(editor)).toBeNull()
  valid = true
  complete = beginPasteAdjustment(editor, 'next', () => valid)
  editor.insertInlineContent('next')
  complete()
  editor.insertInlineContent('conflict')
  expect(pasteAdjustmentState(editor)).toBeNull()
})

it('interprets Markdown only inside the original pasted range', () => {
  const editor = mounted()
  const complete = beginPasteAdjustment(editor, '**hello**', () => true)
  editor.insertInlineContent('**hello**')
  complete()
  pasteAdjustmentState(editor)?.adjust('markdown')
  expect(editor._tiptapEditor.state.doc.textContent).toContain('before hello')
  expect(editor._tiptapEditor.state.doc.textContent).not.toContain('**')
})
