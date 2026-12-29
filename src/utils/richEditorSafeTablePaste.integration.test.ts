import { BlockNoteEditor } from '@blocknote/core'
import { describe, expect, it, vi } from 'vitest'
import { schema } from '../components/editorSchema'
import { installRichEditorMarkdownSerializer } from './richEditorMarkdown'

function pasteTarget() {
  const editor = BlockNoteEditor.create({ schema })
  const paste = vi.fn()
  Object.defineProperty(editor, 'prosemirrorView', {
    configurable: true,
    value: { pasteHTML: paste },
  })
  installRichEditorMarkdownSerializer(editor)
  return { editor, paste }
}

describe('installed rich editor table paste boundary', () => {
  it.each(['-2', '1.5', '1000000'])('removes unsafe colspan %s before passing clipboard markup to ProseMirror', (span) => {
    const { editor, paste } = pasteTarget()
    const markup = `<table><tr><td colspan="${span}">Keep text</td></tr></table>`

    editor.pasteHTML(markup, true)

    const forwarded = String(paste.mock.calls[0]?.[0])
    const parsed = new DOMParser().parseFromString(forwarded, 'text/html')
    expect(parsed.querySelector('td')?.getAttribute('colspan')).toBeNull()
    expect(parsed.querySelector('td')?.textContent).toBe('Keep text')
  })

  it('keeps an ordinary valid table span when installing twice', () => {
    const { editor, paste } = pasteTarget()
    installRichEditorMarkdownSerializer(editor)
    editor.pasteHTML('<table><tr><td colspan="2">Keep text</td></tr></table>', true)

    const parsed = new DOMParser().parseFromString(String(paste.mock.calls[0]?.[0]), 'text/html')
    expect(parsed.querySelector('td')?.getAttribute('colspan')).toBe('2')
    expect(paste).toHaveBeenCalledTimes(1)
  })
})
