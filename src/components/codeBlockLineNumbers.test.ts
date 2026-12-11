import { Node as ProsemirrorNode, Schema } from '@tiptap/pm/model'
import { EditorState } from '@tiptap/pm/state'
import { EditorView } from '@tiptap/pm/view'
import { describe, expect, it, vi } from 'vitest'
import { createCodeBlockLineNumberPlugin } from './codeBlockLineNumbers'

const schema = new Schema({
  nodes: {
    doc: { content: '(paragraph | codeBlock)+' },
    text: { group: 'inline' },
    paragraph: { content: 'text*', toDOM: () => ['p', 0] },
    codeBlock: {
      code: true,
      content: 'text*',
      toDOM: () => ['pre', ['code', 0]],
    },
  },
})

function codeBlock(source: string) {
  return schema.node('codeBlock', null, source ? schema.text(source) : undefined)
}

function renderBlocks(blocks: ReturnType<typeof codeBlock>[]) {
  const host = document.createElement('div')
  const state = EditorState.create({
    doc: schema.node('doc', null, blocks),
    plugins: [createCodeBlockLineNumberPlugin()],
  })
  const view = new EditorView(host, { state })
  return { host, view }
}

function renderCodeBlock(source: string) {
  return renderBlocks([codeBlock(source)])
}

function renderNote(source: string) {
  return renderBlocks([schema.node('paragraph', null, schema.text('Heading')), codeBlock(source)])
}

function lineMarkers(host: HTMLElement) {
  return Array.from(host.querySelectorAll<HTMLElement>('[data-code-line-number]'))
}

function lineNumbers(host: HTMLElement) {
  return lineMarkers(host).map((marker) => marker.dataset.codeLineNumber)
}

describe('code block line numbers', () => {
  it('renders an in-flow marker at every logical line start without changing source text', () => {
    const source = 'one\ntwo\n\nthree\n'
    const { host, view } = renderCodeBlock(source)

    const markers = host.querySelectorAll<HTMLElement>('[data-code-line-number]')
    expect(Array.from(markers, (marker) => marker.dataset.codeLineNumber)).toEqual([
      '1', '2', '3', '4', '5',
    ])
    expect(Array.from(markers, (marker) => marker.getAttribute('contenteditable')))
      .toEqual(['false', 'false', 'false', 'false', 'false'])
    expect(host.querySelector('code')?.textContent).toBe(source)

    view.destroy()
  })

  it('updates markers through editor transactions instead of observing rendered geometry', () => {
    const { host, view } = renderCodeBlock('one')
    const codeBlockStart = 1

    view.dispatch(view.state.tr.insertText('\ntwo\nthree', codeBlockStart + 3))

    expect(Array.from(
      host.querySelectorAll<HTMLElement>('[data-code-line-number]'),
      (marker) => marker.dataset.codeLineNumber,
    )).toEqual(['1', '2', '3'])
    expect(host.querySelector('code')?.textContent).toBe('one\ntwo\nthree')

    view.destroy()
  })

  it('keeps marker DOM when typing in the paragraph above a long code block', () => {
    const source = Array.from({ length: 710 }, (_, index) => `line ${index}`).join('\n')
    const { host, view } = renderNote(source)
    const before = lineMarkers(host)

    view.dispatch(view.state.tr.insertText('!', 2))

    expect(lineMarkers(host)).toHaveLength(710)
    expect(lineMarkers(host).every((marker, index) => marker === before.at(index))).toBe(true)
    expect(host.querySelector('code')?.textContent).toBe(source)
    view.destroy()
  })

  it('does not read code-block source when an unrelated paragraph changes', () => {
    const { view } = renderNote('one\ntwo\nthree')
    const sourceReads = vi.spyOn(ProsemirrorNode.prototype, 'textContent', 'get')
    try {
      view.dispatch(view.state.tr.insertText('!', 2))

      expect(sourceReads.mock.contexts.some(node => node.type.name === 'codeBlock')).toBe(false)
    } finally {
      sourceReads.mockRestore()
      view.destroy()
    }
  })

  it('reuses line marker DOM when text on the first code line grows', () => {
    const { host, view } = renderCodeBlock('one\ntwo\nthree')
    const before = lineMarkers(host)

    view.dispatch(view.state.tr.insertText('!', 2))

    expect(lineMarkers(host).every((marker, index) => marker === before.at(index))).toBe(true)
    expect(lineNumbers(host)).toEqual(['1', '2', '3'])
    expect(host.querySelector('code')?.textContent).toBe('o!ne\ntwo\nthree')
    view.destroy()
  })

  it('numbers a code block inserted as a whole block', () => {
    const { host, view } = renderNote('one')

    view.dispatch(view.state.tr.insert(view.state.doc.content.size, codeBlock('a\nb')))

    expect(lineNumbers(host)).toEqual(['1', '1', '2'])
    view.destroy()
  })

  it('drops deleted block markers and renumbers edits within a code block', () => {
    const { host, view } = renderNote('one\ntwo')
    const start = view.state.doc.child(0).nodeSize

    view.dispatch(view.state.tr.insertText('\nzero', start + 4))
    expect(lineNumbers(host)).toEqual(['1', '2', '3'])
    view.dispatch(view.state.tr.delete(start, view.state.doc.content.size))
    expect(lineNumbers(host)).toEqual([])
    view.destroy()
  })

  it('uses each intermediate document when earlier transaction steps shift a later code edit', () => {
    const { host, view } = renderNote('one\ntwo')
    const start = view.state.doc.child(0).nodeSize
    const prefix = 'a long paragraph prefix '
    const transaction = view.state.tr.insertText(prefix, 1)
      .insertText('\nzero', start + prefix.length + 4)

    view.dispatch(transaction)

    expect(lineNumbers(host)).toEqual(['1', '2', '3'])
    expect(host.querySelector('code')?.textContent).toBe('one\nzero\ntwo')
    view.destroy()
  })
})
