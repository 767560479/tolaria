import { describe, expect, it, vi } from 'vitest'
import { applyHtmlSource, applyMermaidSource } from './sourceBlockUpdates'

describe('source block updates', () => {
  it('updates only the matching live Mermaid block and keeps portable source', () => {
    const updateBlock = vi.fn()
    const editor = { getBlock: () => ({ id: 'm', type: 'mermaidBlock', props: { diagram: 'graph TD\nA-->B' } }), updateBlock }
    expect(applyMermaidSource(editor, 'm', 'graph TD\nA-->B', 'graph LR\nA-->C')).toBe(true)
    expect(updateBlock).toHaveBeenCalledWith('m', {
      type: 'mermaidBlock', props: { diagram: 'graph LR\nA-->C', source: '```mermaid\ngraph LR\nA-->C\n```' },
    })
  })

  it('rejects edits when the original source or block identity changed', () => {
    const updateBlock = vi.fn()
    const editor = { getBlock: () => ({ id: 'm', type: 'mermaidBlock', props: { diagram: 'newer' } }), updateBlock }
    expect(applyMermaidSource(editor, 'm', 'original', 'replacement')).toBe(false)
    expect(applyMermaidSource(editor, 'other', 'newer', 'replacement')).toBe(false)
    expect(updateBlock).not.toHaveBeenCalled()
  })

  it('keeps HTML height and script restrictions while changing source', () => {
    const updateBlock = vi.fn()
    const editor = { getBlock: () => ({ id: 'h', type: 'htmlBlock', props: { html: '<p>old</p>', height: '420', scripts: 'blocked' } }), updateBlock }
    expect(applyHtmlSource(editor, 'h', '<p>old</p>', '<p>new</p>')).toBe(true)
    expect(updateBlock).toHaveBeenCalledWith('h', {
      type: 'htmlBlock', props: { html: '<p>new</p>', height: '420', scripts: 'blocked' },
    })
  })

  it('treats a removed block as stale instead of writing to another block', () => {
    const updateBlock = vi.fn()
    const editor = { getBlock: () => undefined, updateBlock }
    expect(applyHtmlSource(editor, 'missing', '', 'new')).toBe(false)
    expect(updateBlock).not.toHaveBeenCalled()
  })
})
