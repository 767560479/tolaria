import { markdownLanguage } from '@codemirror/lang-markdown'
import { splitFrontmatter } from './wikilinks'
export interface WritingStatistics { characters: number; han: number; words: number }
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
const words = new Intl.Segmenter(undefined, { granularity: 'word' })
export function countWritingText(text: string): WritingStatistics {
  const characters = Array.from(graphemes.segment(text)).filter(part => /\S/u.test(part.segment)).length
  const han = Array.from(text).filter(character => /\p{Script=Han}/u.test(character)).length
  const otherText = text.replace(/\p{Script=Han}/gu, ' ')
  return { characters, han, words: Array.from(words.segment(otherText)).filter(part => part.isWordLike).length }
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
