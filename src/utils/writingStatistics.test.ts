import { describe, expect, it } from 'vitest'
import { countWritingText, markdownWritingText } from './writingStatistics'

describe('writing statistics', () => {
  it('separates Han characters and other words in mixed writing', () => {
    expect(countWritingText('你好 world, café 42!')).toEqual({ characters: 15, han: 2, words: 3 })
  })
  it('counts graphemes without treating emoji, punctuation or whitespace as words', () => {
    expect(countWritingText(' \n👨‍👩‍👧‍👦 e\u0301。\t')).toEqual({ characters: 3, han: 0, words: 1 })
    expect(countWritingText(' \n\t')).toEqual({ characters: 0, han: 0, words: 0 })
  })
  it('excludes metadata, formatting and link destinations from Markdown writing', () => {
    const text = markdownWritingText('---\ntitle: Hidden metadata\n---\n# Hello **world**\n\n[visible](https://hidden.example/path) and [[Target|别名]]\n\n- item\n\n```js\nhello()\n```')
    expect(countWritingText(text).words).toBe(6)
    expect(countWritingText(text).han).toBe(2)
    expect(text).not.toMatch(/Hidden|https|Target|```|\*\*|#|\[|\]/)
  })
  it('preserves literal punctuation in code and ignores thematic separators', () => {
    const text = markdownWritingText('`a*b`\n\n---\n\n> 中文\n\n- [x] done')
    expect(text).toContain('a*b')
    expect(text).not.toContain('---')
    expect(countWritingText(text).han).toBe(2)
  })
  it('counts GFM table cells without pipes or separator syntax', () => {
    expect(countWritingText(markdownWritingText('| a | b |\n| --- | --- |\n| c | d |'))).toEqual({ characters: 4, han: 0, words: 4 })
  })
  it('counts escaped punctuation as visible text while preserving code literals', () => {
    expect(countWritingText(markdownWritingText('\\*literal\\* and `a*b`')).characters).toBe(15)
  })
})
