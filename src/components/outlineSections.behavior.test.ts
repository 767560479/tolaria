import { BlockNoteEditor } from '@blocknote/core'
import { describe, expect, it } from 'vitest'
import { changeEditorSectionLevel, moveEditorSection } from './outlineSections'

function createEditor() {
  const editor = BlockNoteEditor.create({ initialContent: [
    { id: 'title', type: 'heading', props: { level: 1 }, content: 'Title' },
    { id: 'a', type: 'heading', props: { level: 2 }, content: 'A' },
    { id: 'a-body', type: 'paragraph', content: 'A body' },
    { id: 'b', type: 'heading', props: { level: 2 }, content: 'B' },
    { id: 'b-body', type: 'paragraph', content: 'B body' },
  ] })
  editor._tiptapEditor.mount(document.createElement('div'))
  return editor
}

describe('outline editor operations', () => {
  it('moves the whole section and restores it with a single undo', () => {
    const editor = createEditor()
    try {
      const original = editor.document.map(block => block.id)
      expect(moveEditorSection(editor, 'a', 'b', 'after')).toBe(true)
      const existingIds = new Set(original)
      expect(editor.document.filter(block => existingIds.has(block.id)).map(block => block.id)).toEqual(['title', 'b', 'b-body', 'a', 'a-body'])
      expect(editor.undo()).toBe(true)
      expect(editor.document.filter(block => existingIds.has(block.id)).map(block => block.id)).toEqual(original)
    } finally { editor._tiptapEditor.destroy() }
  })

  it('changes a section level in one undo step without changing the title', () => {
    const editor = createEditor()
    try {
      expect(changeEditorSectionLevel(editor, 'a', 1)).toBe(true)
      expect(editor.getBlock('a')?.props).toMatchObject({ level: 3 })
      expect(editor.getBlock('title')?.props).toMatchObject({ level: 1 })
      expect(editor.undo()).toBe(true)
      expect(editor.getBlock('a')?.props).toMatchObject({ level: 2 })
    } finally { editor._tiptapEditor.destroy() }
  })
})
