import { markdownLanguage } from '@codemirror/lang-markdown'
import { splitFrontmatter } from './wikilinks'
export interface WritingStatistics { characters: number; han: number; words: number }
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
const words = new Intl.Segmenter(undefined, { granularity: 'word' })
export function countWritingText(text: string): WritingStatistics {
  let characters = 0
  let han = 0
  let wordCount = 0
  for (const part of graphemes.segment(text)) if (/\S/u.test(part.segment)) characters += 1
  for (const character of text) if (/\p{Script=Han}/u.test(character)) han += 1
  const otherText = text.replace(/\p{Script=Han}/gu, ' ')
  for (const part of words.segment(otherText)) if (part.isWordLike) wordCount += 1
  return { characters, han, words: wordCount }
}
export function markdownWritingText(source: string): string {
  const [, body] = splitFrontmatter(source)
  const text = body.replace(/\[\[([^\]\n]+)\]\]/g, (_, target: string) => target.includes('|') ? target.slice(target.indexOf('|') + 1) : target)
  const hidden: Array<[number, number]> = []
  markdownLanguage.parser.parse(text).iterate({ enter(node) {
    if (node.name === 'Escape') { hidden.push([node.from, node.from + 1]); return false }
    if (node.name.endsWith('Mark') || ['URL', 'LinkTitle', 'LinkLabel', 'CodeInfo', 'HorizontalRule', 'HTMLTag', 'Comment', 'TableDelimiter'].includes(node.name)) {
      hidden.push([node.from, node.to])
      return false
    }
  } })
  const characters = text.split('')
  for (const [from, to] of hidden) characters.fill(' ', from, to)
  return characters.join('').replace(/^(\s*)\[[ xX]\]\s/gm, '$1')
}
