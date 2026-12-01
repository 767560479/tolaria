import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { BlockNoteEditor } from '@blocknote/core'
type Editor = BlockNoteEditor['_tiptapEditor']
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RichEditorFindBar } from './RichEditorFindBar'
import { findRichEditorMatches } from './richEditorFind'
const editors: Editor[] = []
const owners = new Map<Editor, { undo: () => boolean; redo: () => boolean }>()
function makeEditor() {
  const owner = BlockNoteEditor.create({ initialContent: [{ type: 'paragraph', content: 'hello hello' }] })
  const editor = owner._tiptapEditor
  owners.set(editor, owner)
  editor.mount(document.createElement('div'))
  editors.push(editor)
  return editor
}
afterEach(() => { for (const editor of editors.splice(0)) editor.destroy(); owners.clear() })
describe('rich find bar', () => {
  it('focuses the find input when its open state is committed', () => {
    const editor = makeEditor()
    const frames: FrameRequestCallback[] = []
    const animation = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { frames.push(callback); return frames.length })
    try {
      render(<RichEditorFindBar editor={editor} path="a.md" request={{ id: 1, path: 'a.md', replace: false }} />)
      act(() => { for (const frame of frames.splice(0)) frame(0) })
      expect(screen.getByRole('textbox', { name: 'Find' })).toHaveFocus()
    } finally { animation.mockRestore() }
  })
  it('does not read the editor document while the find bar is closed', () => {
    const editor = { get state(): never { throw new Error('editor state is not ready') } } as Editor
    expect(() => render(<RichEditorFindBar editor={editor} path="a.md" />)).not.toThrow()
  })

  it('leaves Enter on action buttons available for native keyboard activation', async () => {
    const editor = makeEditor()
    render(<RichEditorFindBar editor={editor} path="a.md" request={{ id: 1, path: 'a.md', replace: true }} />)
    fireEvent.change(await screen.findByRole('textbox', { name: 'Find' }), { target: { value: 'hello' } })
    const button = screen.getByRole('button', { name: 'All', exact: true })
    button.focus()
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    fireEvent(button, enter)
    expect(enter.defaultPrevented).toBe(false)
  })

  it('includes new text typed at a captured selection boundary', async () => {
    const editor = makeEditor()
    const first = findRichEditorMatches(editor.state.doc, 'hello', { caseSensitive: false, regex: false }).matches[0]
    editor.commands.setTextSelection({ from: first.from, to: first.to })
    render(<RichEditorFindBar editor={editor} path="a.md" request={{ id: 1, path: 'a.md', replace: false }} />)
    fireEvent.change(await screen.findByRole('textbox', { name: 'Find' }), { target: { value: 'hello' } })
    fireEvent.click(screen.getByRole('button', { name: 'In selection' }))
    act(() => editor.view.dispatch(editor.state.tr.insertText('hello ', first.from)))
    expect(screen.getByRole('status')).toHaveTextContent('1 / 2')
  })

  it('keeps a single replacement separate from subsequent typing in undo and redo', async () => {
    const editor = makeEditor()
    render(<RichEditorFindBar editor={editor} path="a.md" request={{ id: 1, path: 'a.md', replace: true }} />)
    fireEvent.change(await screen.findByRole('textbox', { name: 'Find' }), { target: { value: 'hello' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'Replace' }), { target: { value: 'world' } })
    fireEvent.click(screen.getByRole('button', { name: 'Replace', exact: true }))
    expect(editor.state.doc.textContent).toBe('world hello')
    const first = findRichEditorMatches(editor.state.doc, 'world', { caseSensitive: false, regex: false }).matches[0]
    act(() => editor.view.dispatch(editor.state.tr.insertText('!', first.to)))
    act(() => { owners.get(editor)?.undo() })
    expect(editor.state.doc.textContent).toBe('world hello')
    act(() => { owners.get(editor)?.undo() })
    expect(editor.state.doc.textContent).toBe('hello hello')
    act(() => { owners.get(editor)?.redo(); owners.get(editor)?.redo() })
    expect(editor.state.doc.textContent).toBe('world! hello')
  })
  it('keeps replacement text inside the fixed selection scope at both boundaries', async () => {
    const editor = makeEditor()
    const matches = findRichEditorMatches(editor.state.doc, 'hello', { caseSensitive: false, regex: false }).matches
    editor.commands.setTextSelection({ from: matches[0].from, to: matches[0].to })
    render(<RichEditorFindBar editor={editor} path="a.md" request={{ id: 1, path: 'a.md', replace: true }} />)
    fireEvent.change(await screen.findByRole('textbox', { name: 'Find' }), { target: { value: 'hello' } })
    fireEvent.click(screen.getByRole('button', { name: 'In selection' }))
    expect(screen.getByRole('status')).toHaveTextContent('1 / 1')
    fireEvent.change(screen.getByRole('textbox', { name: 'Replace' }), { target: { value: 'hello longer' } })
    fireEvent.click(screen.getByRole('button', { name: 'All', exact: true }))
    expect(editor.state.doc.textContent).toBe('hello longer hello')
    expect(screen.getByRole('status')).toHaveTextContent('1 / 1')
  })

  it('closes and clears note-specific scope when the note changes', async () => {
    const editor = makeEditor()
    const view = render(<RichEditorFindBar editor={editor} path="a.md" request={{ id: 1, path: 'a.md', replace: false }} />)
    await screen.findByRole('textbox', { name: 'Find' })
    view.rerender(<RichEditorFindBar editor={editor} path="b.md" request={{ id: 1, path: 'a.md', replace: false }} />)
    await waitFor(() => expect(screen.queryByRole('search')).not.toBeInTheDocument())
  })

  it('does not interpret composition Enter or Escape as find commands', async () => {
    const editor = makeEditor()
    render(<RichEditorFindBar editor={editor} path="a.md" request={{ id: 1, path: 'a.md', replace: false }} />)
    const input = await screen.findByRole('textbox', { name: 'Find' })
    fireEvent.change(input, { target: { value: 'hello' } })
    const selection = editor.state.selection
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true, keyCode: 229 })
    fireEvent.keyDown(input, { key: 'Escape', isComposing: true, keyCode: 229 })
    expect(editor.state.selection.eq(selection)).toBe(true)
    expect(screen.getByRole('search')).toBeInTheDocument()
  })
  it('finds and replaces in the live document without moving input focus', async () => {
    const editor = makeEditor()
    render(<RichEditorFindBar editor={editor} path="a.md" request={{ id: 1, path: 'a.md', replace: true }} />)
    const input = await screen.findByRole('textbox', { name: 'Find' })
    await waitFor(() => expect(document.activeElement).toBe(input))
    fireEvent.change(input, { target: { value: 'hello' } })
    expect(screen.getByRole('status').textContent).toBe('1 / 2')
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(document.activeElement).toBe(input)
    fireEvent.change(screen.getByRole('textbox', { name: 'Replace' }), { target: { value: 'world' } })
    fireEvent.click(screen.getByRole('button', { name: 'All', exact: true }))
    expect(editor.state.doc.textContent).toBe('world world')
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(screen.queryByRole('search')).toBeNull()
  })
  it('keeps read-only content unchanged and clears decorations on unmount', async () => {
    const editor = makeEditor()
    const count = editor.state.plugins.length
    const view = render(<RichEditorFindBar editor={editor} path="a.md" readOnly request={{ id: 1, path: 'a.md', replace: true }} />)
    fireEvent.change(await screen.findByRole('textbox', { name: 'Find' }), { target: { value: 'hello' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'Replace' }), { target: { value: 'world' } })
    fireEvent.click(screen.getByRole('button', { name: 'All', exact: true }))
    expect(editor.state.doc.textContent).toBe('hello hello')
    expect(editor.state.plugins.length).toBe(count + 1)
    act(() => view.unmount())
    await waitFor(() => expect(editor.state.plugins.length).toBe(count))
  })
})
