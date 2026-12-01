import { Schema } from '@tiptap/pm/model'
import { EditorState } from '@tiptap/pm/state'
import { history, undo } from '@tiptap/pm/history'
import { describe, expect, it } from 'vitest'
import { findRichEditorMatches, replaceRichEditorMatches } from './richEditorFind'

const schema = new Schema({
  nodes: { doc: { content: 'paragraph+' }, paragraph: { content: 'inline*', group: 'block' }, text: { group: 'inline' }, atom: { group: 'inline', inline: true, atom: true } },
  marks: { bold: {} },
})
const options = { caseSensitive: false, regex: false }
const paragraph = (text: string) => schema.node('paragraph', null, schema.text(text))

describe('rich editor find', () => {
  it('finds a phrase across differently styled text runs with exact document positions', () => {
    const doc = schema.node('doc', null, schema.node('paragraph', null, [schema.text('hello '), schema.text('world', [schema.mark('bold')])]))
    expect(findRichEditorMatches(doc, 'HELLO world', options).matches).toEqual([{ from: 1, to: 12, text: 'hello world' }])
  })

  it('never matches across paragraphs or inline structural atoms', () => {
    const doc = schema.node('doc', null, [schema.node('paragraph', null, [schema.text('hello'), schema.node('atom'), schema.text('world')]), paragraph('again')])
    expect(findRichEditorMatches(doc, 'helloworld', options).matches).toEqual([])
    expect(findRichEditorMatches(doc, 'worldagain', options).matches).toEqual([])
  })

  it('restricts matching to the captured selection', () => {
    const doc = schema.node('doc', null, paragraph('one one'))
    expect(findRichEditorMatches(doc, 'one', options, { from: 5, to: 8 }).matches).toEqual([{ from: 5, to: 8, text: 'one' }])
  })

  it('rejects invalid and zero-length regular expressions', () => {
    const doc = schema.node('doc', null, paragraph('hello'))
    expect(findRichEditorMatches(doc, '[', { ...options, regex: true }).error).not.toBeNull()
    expect(findRichEditorMatches(doc, '^', { ...options, regex: true }).error).not.toBeNull()
  })

  it('replaces all matches as one undoable transaction, preserving unaffected marks', () => {
    const doc = schema.node('doc', null, schema.node('paragraph', null, [schema.text('prefix ', [schema.mark('bold')]), schema.text('one one')]))
    let state = EditorState.create({ schema, doc, plugins: [history()] })
    const matches = findRichEditorMatches(doc, 'one', options).matches
    state = state.apply(replaceRichEditorMatches(state, matches, 'one', 'changed', options))
    expect(state.doc.textContent).toBe('prefix changed changed')
    expect(state.doc.firstChild?.firstChild?.marks[0]?.type.name).toBe('bold')
    expect(undo(state, transaction => { state = state.apply(transaction) })).toBe(true)
    expect(state.doc.eq(doc)).toBe(true)
  })

  it('uses existing safe regex replacement semantics including capture groups', () => {
    const doc = schema.node('doc', null, paragraph('one one'))
    const state = EditorState.create({ schema, doc })
    const regex = { ...options, regex: true }
    const matches = findRichEditorMatches(doc, '(o)(ne)', regex).matches
    expect(state.apply(replaceRichEditorMatches(state, matches, '(o)(ne)', '$2-$1', regex)).doc.textContent).toBe('ne-o ne-o')
  })
})
