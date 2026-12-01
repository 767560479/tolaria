import { BlockNoteEditor } from '@blocknote/core'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SelectionAiButton, SelectionAiController } from './SelectionAiController'
import { requestSelectionAi, loadSelectionAiSettings } from '../utils/selectionAi'
vi.mock('../utils/selectionAi', () => ({ requestSelectionAi: vi.fn(), loadSelectionAiSettings: vi.fn() }))
beforeEach(() => { vi.mocked(loadSelectionAiSettings).mockReset().mockResolvedValue({ ai_features_enabled: true } as never) })
const dispose: Array<() => void> = []
afterEach(() => { cleanup(); dispose.splice(0).forEach(fn => fn()); vi.clearAllMocks() })
function setup(content = 'before selected after') {
  const host = document.createElement('div'); document.body.append(host)
  const editor = BlockNoteEditor.create({ initialContent: [{ type: 'paragraph', content }, { type: 'paragraph', content: '' }] })
  editor.mount(host); editor._tiptapEditor.view.dispatch(editor._tiptapEditor.state.tr); dispose.push(() => { editor.unmount(); host.remove() })
  editor._tiptapEditor.commands.setTextSelection({ from: 10, to: 18 })
  const view = (identity: string, toolbar = true) => <SelectionAiController editor={editor} identity={identity}>{toolbar && <SelectionAiButton />}</SelectionAiController>
  const result = render(view('one'))
  fireEvent.click(screen.getByRole('button', { name: 'Edit selection with AI' }))
  return { editor, result, view }
}
async function generate() {
  fireEvent.click(screen.getByRole('button', { name: 'Rewrite' }))
  await waitFor(() => expect(requestSelectionAi).toHaveBeenCalled())
  return vi.mocked(requestSelectionAi).mock.calls.at(-1)![0]
}
function structuredSetup(initialContent: NonNullable<Parameters<typeof BlockNoteEditor.create>[0]>['initialContent'], selectionEndAtNextBlock = false) {
  const host = document.createElement('div'); document.body.append(host)
  const editor = BlockNoteEditor.create({ initialContent }); editor.mount(host)
  dispose.push(() => { editor.unmount(); host.remove() })
  let from = 0; let to = 0
  editor._tiptapEditor.state.doc.descendants((node, pos) => {
    if (node.isText && node.text?.includes('selected')) { from = pos + node.text.indexOf('selected'); to = from + 8 }
    if (selectionEndAtNextBlock && node.isText && node.text === 'untouched') to = pos
  })
  editor._tiptapEditor.commands.setTextSelection({ from, to })
  render(<SelectionAiController editor={editor} identity="structured"><SelectionAiButton /></SelectionAiController>)
  fireEvent.click(screen.getByRole('button', { name: 'Edit selection with AI' }))
  return editor
}
it('inserts below the last selected text block when the selection ends at the next text start', async () => {
  const editor = structuredSetup([{ type: 'paragraph', content: 'selected' }, { type: 'paragraph', content: 'untouched' }, { type: 'paragraph', content: '' }], true)
  const request = await generate(); act(() => { request.onText('generated'); request.onDone() })
  fireEvent.click(screen.getByRole('button', { name: 'Insert below' }))
  await waitFor(() => expect(editor.document[1].content).toMatchObject([{ text: 'generated' }]))
  expect(editor.document[2].content).toMatchObject([{ text: 'untouched' }])
})
it('replaces with multiple Markdown blocks without losing surrounding text and undo', async () => {
  const { editor } = setup(); const original = editor._tiptapEditor.state.doc.toJSON()
  const request = await generate(); act(() => { request.onText('first\n\n- second\n- third'); request.onDone() })
  fireEvent.click(screen.getByRole('button', { name: 'Replace selection' }))
  await waitFor(() => expect(editor._tiptapEditor.state.doc.textContent).toContain('second'))
  expect(editor._tiptapEditor.state.doc.textContent).toContain('before first')
  expect(editor._tiptapEditor.state.doc.textContent).toContain('third after')
  expect(editor.document.some(block => block.type === 'bulletListItem')).toBe(true)
  act(() => editor.undo()); expect(editor._tiptapEditor.state.doc.toJSON()).toEqual(original)
  act(() => editor.redo()); expect(editor._tiptapEditor.state.doc.textContent).toContain('second')
})
it('inserts next to a selected nested list item while retaining its parent and siblings', async () => {
  const editor = structuredSetup([{ type: 'bulletListItem', content: 'parent', children: [{ type: 'bulletListItem', content: 'selected' }, { type: 'bulletListItem', content: 'sibling' }] }, { type: 'paragraph', content: '' }])
  const original = editor._tiptapEditor.state.doc.toJSON()
  const request = await generate(); act(() => { request.onText('generated'); request.onDone() })
  fireEvent.click(screen.getByRole('button', { name: 'Insert below' }))
  await waitFor(() => expect(editor.document[0].children[1].content).toMatchObject([{ text: 'generated' }]))
  expect(editor.document[0].content).toMatchObject([{ text: 'parent' }])
  expect(editor.document[0].children[2].content).toMatchObject([{ text: 'sibling' }])
  act(() => editor.undo()); expect(editor._tiptapEditor.state.doc.toJSON()).toEqual(original)
})
it('rejects whitespace-only selections without making a request', () => {
  setup('before          after')
  expect(screen.getByRole('button', { name: 'Rewrite' })).toBeDisabled()
  expect(requestSelectionAi).not.toHaveBeenCalled()
})
it('closes completed review when switching to a different note', async () => {
  const { result, view } = setup(); const request = await generate()
  act(() => { request.onText('old result'); request.onDone() })
  result.rerender(view('two'))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
it.each(['ready', 'loading'])('resets a %s review when the editor instance changes under the same note identity', async status => {
  const { result } = setup(); const request = await generate()
  if (status === 'ready') act(() => { request.onText('old editor result'); request.onDone() })
  const host = document.createElement('div'); document.body.append(host)
  const editor = BlockNoteEditor.create({ initialContent: [{ type: 'paragraph', content: 'replacement editor' }] })
  editor.mount(host); dispose.push(() => { editor.unmount(); host.remove() })
  result.rerender(<SelectionAiController editor={editor} identity="one"><SelectionAiButton /></SelectionAiController>)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  act(() => { request.onText('late'); request.onDone() })
  expect(screen.queryByDisplayValue('late')).not.toBeInTheDocument()
})
it.each(['resolve', 'reject'])('ignores a late apply settings %s after cancel and reopen', async outcome => {
  setup(); const first = await generate()
  act(() => { first.onText('old result'); first.onDone() })
  let resolve!: (value: Awaited<ReturnType<typeof loadSelectionAiSettings>>) => void
  let reject!: (reason: Error) => void
  vi.mocked(loadSelectionAiSettings).mockImplementationOnce(() => new Promise((yes, no) => { resolve = yes; reject = no }))
  fireEvent.click(screen.getByRole('button', { name: 'Replace selection' }))
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  fireEvent.click(screen.getByRole('button', { name: 'Edit selection with AI' }))
  const second = await generate()
  act(() => { second.onText('new result'); second.onDone() })
  await act(async () => { if (outcome === 'resolve') resolve({ ai_features_enabled: false } as never); else reject(new Error('old request failed')); await Promise.resolve() })
  expect(screen.getByRole('button', { name: 'Replace selection' })).toBeEnabled()
  expect(screen.getByDisplayValue('new result')).toBeInTheDocument()
})
it('retains review after toolbar hides and explicitly replaces selected text with one undo', async () => {
  const { editor, result, view } = setup(); const original = editor._tiptapEditor.state.doc.toJSON()
  const request = await generate(); expect(request.text).toBe('selected')
  act(() => { request.onText('**changed**'); request.onDone() })
  result.rerender(view('one', false))
  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(editor._tiptapEditor.state.doc.toJSON()).toEqual(original)
  fireEvent.click(screen.getByRole('button', { name: 'Replace selection' }))
  await waitFor(() => expect(editor._tiptapEditor.state.doc.textContent).toContain('before changed after'))
  act(() => editor.undo()); expect(editor._tiptapEditor.state.doc.toJSON()).toEqual(original)
  act(() => editor.redo()); expect(editor._tiptapEditor.state.doc.textContent).toContain('before changed after')
})
it('inserts below the selected owning block and undoes in one step', async () => {
  const { editor } = setup(); const original = editor._tiptapEditor.state.doc.toJSON(); const request = await generate()
  act(() => { request.onText('new paragraph'); request.onDone() })
  fireEvent.click(screen.getByRole('button', { name: 'Insert below' }))
  await waitFor(() => expect(editor.document[1].content).toMatchObject([{ text: 'new paragraph' }]))
  expect(editor._tiptapEditor.state.doc.textContent).toBe('before selected afternew paragraph')
  act(() => editor.undo()); expect(editor._tiptapEditor.state.doc.toJSON()).toEqual(original)
})
it.each(['edit', 'note', 'cancel'])('ignores late reply after %s', async reason => {
  const { editor, result, view } = setup(); const request = await generate()
  if (reason === 'edit') act(() => { editor._tiptapEditor.view.dispatch(editor._tiptapEditor.state.tr.insertText('x', 2)) })
  if (reason === 'note') result.rerender(view('two'))
  if (reason === 'cancel') fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  act(() => { request.onText('late'); request.onDone() })
  expect(screen.queryByDisplayValue('late')).toBeNull()
})
