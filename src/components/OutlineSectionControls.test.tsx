import { act, fireEvent, render, screen } from '@testing-library/react'
import { BlockNoteEditor } from '@blocknote/core'
import { afterEach, describe, expect, it } from 'vitest'
import type { VaultEntry } from '../types'
import { TableOfContentsPanel } from './TableOfContentsPanel'
import { collapsedSectionHiddenBlockIds } from './tolariaCollapsedSections'

const editors: BlockNoteEditor[] = []
function setup(editable = true) {
  const editor = BlockNoteEditor.create({ initialContent: [
    { id: 'title', type: 'heading', props: { level: 1 }, content: 'Title' },
    { id: 'a', type: 'heading', props: { level: 2 }, content: 'First section' },
    { id: 'a-body', type: 'paragraph', content: 'First body' },
    { id: 'b', type: 'heading', props: { level: 2 }, content: 'Second section' },
    { id: 'b-body', type: 'paragraph', content: 'Second body' },
  ] })
  editor._tiptapEditor.mount(document.createElement('div'))
  editors.push(editor)
  const entry = { path: '/vault/note.md', title: 'Title', filename: 'note.md', createdAt: null, modifiedAt: null, fileSize: 0 } as VaultEntry
  render(<TableOfContentsPanel editor={editor} sectionEditor={editable ? editor : undefined} entry={entry} onClose={() => {}} />)
  return editor
}
afterEach(() => { for (const editor of editors.splice(0)) editor._tiptapEditor.destroy() })

describe('outline editing controls', () => {
  it('moves a complete section through the mouse-accessible actions menu', async () => {
    const editor = setup()
    const actions = await screen.findAllByRole('button', { name: 'Section actions' })
    fireEvent.pointerDown(actions[0], { button: 0, ctrlKey: false })
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Move section down' }))
    expect(editor.document.filter(block => ['title', 'a', 'a-body', 'b', 'b-body'].includes(block.id)).map(block => block.id)).toEqual(['title', 'b', 'b-body', 'a', 'a-body'])
    act(() => { editor.undo() })
    expect(editor.document.slice(0, 5).map(block => block.id)).toEqual(['title', 'a', 'a-body', 'b', 'b-body'])
  })

  it('collapses and expands body sections while keeping the title visible', () => {
    const editor = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Collapse all sections' }))
    expect(collapsedSectionHiddenBlockIds(editor).has('a-body')).toBe(true)
    expect(collapsedSectionHiddenBlockIds(editor).has('title')).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Expand all sections' }))
    expect(collapsedSectionHiddenBlockIds(editor).size).toBe(0)
  })

  it('keeps a source-only or inactive outline read-only', async () => {
    setup(false)
    await screen.findByRole('button', { name: 'First section' })
    expect(screen.queryByRole('button', { name: 'Section actions' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Collapse all sections' })).not.toBeInTheDocument()
  })
})
