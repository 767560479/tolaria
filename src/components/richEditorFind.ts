import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import type { EditorState, Transaction } from '@tiptap/pm/state'
import { closeHistory } from '@tiptap/pm/history'
import { findEditorMatches, replacementForEditorFindMatch, type EditorFindMatch, type EditorFindOptions, type EditorFindResult } from '../utils/editorFind'

interface TextRun { from: number; text: string }
export interface RichEditorFindScope { from: number; to: number }

function textRuns(doc: ProseMirrorNode): TextRun[] {
  const runs: TextRun[] = []
  doc.descendants((node, position) => {
    if (!node.isTextblock) return true
    let current: TextRun | null = null
    node.forEach((child, offset) => {
      if (!child.isText) { current = null; return }
      const from = position + 1 + offset
      if (current && current.from + current.text.length === from) current.text += child.text ?? ''
      else { current = { from, text: child.text ?? '' }; runs.push(current) }
    })
    return false
  })
  return runs
}

export function findRichEditorMatches(doc: ProseMirrorNode, query: string, options: EditorFindOptions, scope?: RichEditorFindScope): EditorFindResult {
  const matches: EditorFindMatch[] = []
  const validity = findEditorMatches('', query, options)
  if (validity.error) return validity
  for (const run of textRuns(doc)) {
    const start = Math.max(0, (scope?.from ?? run.from) - run.from)
    const end = Math.min(run.text.length, (scope?.to ?? run.from + run.text.length) - run.from)
    if (end <= start) continue
    const result = findEditorMatches(run.text.slice(start, end), query, options)
    if (result.error) return { error: result.error, matches: [] }
    for (const match of result.matches) matches.push({ ...match, from: run.from + start + match.from, to: run.from + start + match.to })
  }
  return { matches, error: null }
}

export function replaceRichEditorMatches(state: EditorState, matches: readonly EditorFindMatch[], query: string, replacement: string, options: EditorFindOptions): Transaction {
  const transaction = closeHistory(state.tr)
  for (const match of [...matches].sort((left, right) => right.from - left.from)) {
    transaction.insertText(replacementForEditorFindMatch(match, query, replacement, options), match.from, match.to)
  }
  return transaction
}
