import { Schema } from '@tiptap/pm/model'
import { EditorState, TextSelection } from '@tiptap/pm/state'
import { EditorView } from '@tiptap/pm/view'
import { afterEach, describe, expect, it } from 'vitest'
import { createMathInputExtension } from './mathInputExtension'

const schema = new Schema({
  nodes: {
    doc: { content: 'paragraph+' },
    paragraph: { content: 'inline*', toDOM: () => ['p', 0] },
    text: { group: 'inline' },
    mathInline: {
      group: 'inline', inline: true, atom: true,
      attrs: { latex: { default: '' } },
      toDOM: () => ['span', { class: 'math' }],
    },
  },
})

const cleanups: Array<() => void> = []
afterEach(() => cleanups.splice(0).forEach(cleanup => cleanup()))

function mountMathNote() {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const firstFormula = schema.node('mathInline', { latex: 'x' })
  const secondFormula = schema.node('mathInline', { latex: 'y' })
  const doc = schema.node('doc', null, [schema.node('paragraph', null, [
    schema.text('before '), firstFormula, schema.text(' middle '), secondFormula,
    schema.text(' after $z^2$'),
  ])])
  const state = EditorState.create({ doc, selection: TextSelection.create(doc, doc.content.size - 1) })
  const view = new EditorView(host, { state })
  const editor = { _tiptapEditor: { view }, prosemirrorView: view }
  const extension = createMathInputExtension()({ editor: editor as never })
  const controller = new AbortController()
  extension.mount?.({ dom: host, root: document, signal: controller.signal })
  cleanups.push(() => { controller.abort(); view.destroy(); host.remove() })
  return {
    view,
    input(isComposing = false) {
      const event = new InputEvent('beforeinput', {
        inputType: 'insertText', data: ' ', isComposing, cancelable: true,
      })
      host.dispatchEvent(event)
      return event
    },
  }
}

describe('inline math positions after rendered formulas', () => {
  it('replaces only the completed source when earlier atoms take document positions', () => {
    const { view, input } = mountMathNote()
    const event = input()

    expect(event.defaultPrevented).toBe(true)
    expect(view.state.doc.child(0).toJSON()).toEqual({
      type: 'paragraph', content: [
        { type: 'text', text: 'before ' },
        { type: 'mathInline', attrs: { latex: 'x' } },
        { type: 'text', text: ' middle ' },
        { type: 'mathInline', attrs: { latex: 'y' } },
        { type: 'text', text: ' after ' },
        { type: 'mathInline', attrs: { latex: 'z^2' } },
        { type: 'text', text: ' ' },
      ],
    })
  })

  it('leaves the document and native event alone while IME is composing', () => {
    const { view, input } = mountMathNote()
    const before = view.state.doc

    expect(input(true).defaultPrevented).toBe(false)
    expect(view.state.doc).toBe(before)
  })
})
