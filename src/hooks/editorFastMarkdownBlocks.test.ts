import { describe, expect, it, vi } from 'vitest'
import {
  tryParseFastMarkdownBlocks,
  tryParseFastMarkdownBlocksOffThread,
} from './editorFastMarkdownBlocks'

describe('tryParseFastMarkdownBlocks', () => {
  it.each([
    ['email addresses', 'email@example.com '],
    ['identifiers', 'record~key@namespace '],
    ['unclosed link labels', '[identifier '],
    ['invalid link labels', '[identifier ], '],
    ['unclosed link targets', '[identifier](missing '],
  ])('bounds total search distance for repeated %s', (_name, fragment) => {
    const markdown = fragment.repeat(2_000)
    const nativeIndexOf = String.prototype.indexOf
    let searchedCharacters = 0
    const searches = vi.spyOn(String.prototype, 'indexOf').mockImplementation(function (
      this: string, needle: string, from = 0,
    ) {
      const found = nativeIndexOf.call(this, needle, from)
      searchedCharacters += Math.max(0, (found === -1 ? this.length : found + needle.length) - from)
      return found
    })
    let result: ReturnType<typeof tryParseFastMarkdownBlocks>
    try {
      result = tryParseFastMarkdownBlocks(markdown)
    } finally {
      searches.mockRestore()
    }

    expect(result.supported).toBe(true)
    expect(result.blocks).toEqual([{ type: 'paragraph', children: [], content: [
      { type: 'text', text: markdown.trim(), styles: {} },
    ] }])
    expect(searchedCharacters).toBeLessThan(markdown.length * 10)
  })

  it('parses a large literal paragraph without visiting every character as inline syntax', () => {
    const markdown = 'A long plain text paragraph with Chinese 文字 and numbers 123. '.repeat(1_000)
    const charReads = vi.spyOn(String.prototype, 'charAt')
    let result: ReturnType<typeof tryParseFastMarkdownBlocks>
    let reads: number
    try {
      result = tryParseFastMarkdownBlocks(markdown)
      reads = charReads.mock.calls.length
    } finally {
      charReads.mockRestore()
    }

    expect(result.supported).toBe(true)
    expect(result.blocks).toEqual([{ type: 'paragraph', children: [], content: [
      { type: 'text', text: markdown.trim(), styles: {} },
    ] }])
    expect(reads).toBeLessThan(1_000)
  })

  it('preserves escaped delimiters, styles, links, and durable tokens between literal runs', () => {
    const token = '@@TOLARIA_MATH_INLINE:formula_1@@'
    const result = tryParseFastMarkdownBlocks(
      'plain \\*literal\\* **bold** [*label*](https://example.com) `code` '
        + `${token} end\\`,
    )

    expect(result.supported).toBe(true)
    expect(result.blocks).toEqual([{ type: 'paragraph', children: [], content: [
      { type: 'text', text: 'plain *literal* ', styles: {} },
      { type: 'text', text: 'bold', styles: { bold: true } },
      { type: 'text', text: ' ', styles: {} },
      { type: 'link', href: 'https://example.com', content: [
        { type: 'text', text: 'label', styles: { italic: true } },
      ] },
      { type: 'text', text: ' ', styles: {} },
      { type: 'text', text: 'code', styles: { code: true } },
      { type: 'text', text: ` ${token} end\\`, styles: {} },
    ] }])
  })

  it('keeps delimiter searches correct after invalid links, escaped closers, and repeated styles', () => {
    const result = tryParseFastMarkdownBlocks(
      '[literal] **one** [valid](https://example.com) **two** `a\\`b` *c\\*d*',
    )

    expect(result.blocks).toEqual([{ type: 'paragraph', children: [], content: [
      { type: 'text', text: '[literal] ', styles: {} },
      { type: 'text', text: 'one', styles: { bold: true } },
      { type: 'text', text: ' ', styles: {} },
      { type: 'link', href: 'https://example.com', content: [
        { type: 'text', text: 'valid', styles: {} },
      ] },
      { type: 'text', text: ' ', styles: {} },
      { type: 'text', text: 'two', styles: { bold: true } },
      { type: 'text', text: ' ', styles: {} },
      { type: 'text', text: 'a\\`b', styles: { code: true } },
      { type: 'text', text: ' ', styles: {} },
      { type: 'text', text: 'c*d', styles: { italic: true } },
    ] }])
  })

  it('parses common long-note Markdown blocks directly', () => {
    const markdown = [
      '# Project Alpha',
      '',
      'A paragraph with **bold**, *italic*, ~~strike~~, `code`, and [docs](https://example.com).',
      '',
      '- Parent',
      '  - Child',
      '- [x] Done',
      '1. First',
      '2. Second',
      '',
      '> Quote',
      '',
      '```ts',
      'const answer = 42',
      '```',
      '',
      '| Name | Status |',
      '| --- | --- |',
      '| Alpha | Ready |',
      '',
      '---',
    ].join('\n')

    const result = tryParseFastMarkdownBlocks(markdown)

    expect(result.supported).toBe(true)
    expect(result.blocks).toEqual([
      expect.objectContaining({ type: 'heading', props: expect.objectContaining({ level: 1 }) }),
      expect.objectContaining({
        type: 'paragraph',
        content: expect.arrayContaining([
          expect.objectContaining({ styles: expect.objectContaining({ bold: true }), text: 'bold' }),
          expect.objectContaining({ styles: expect.objectContaining({ italic: true }), text: 'italic' }),
          expect.objectContaining({ styles: expect.objectContaining({ strike: true }), text: 'strike' }),
          expect.objectContaining({ styles: expect.objectContaining({ code: true }), text: 'code' }),
          expect.objectContaining({ type: 'link', href: 'https://example.com' }),
        ]),
      }),
      expect.objectContaining({
        type: 'bulletListItem',
        children: [expect.objectContaining({ type: 'bulletListItem' })],
      }),
      expect.objectContaining({ type: 'checkListItem', props: expect.objectContaining({ checked: true }) }),
      expect.objectContaining({ type: 'numberedListItem' }),
      expect.objectContaining({ type: 'numberedListItem', props: expect.objectContaining({ start: 2 }) }),
      expect.objectContaining({ type: 'quote' }),
      expect.objectContaining({ type: 'codeBlock', props: expect.objectContaining({ language: 'ts' }) }),
      expect.objectContaining({ type: 'table' }),
      expect.objectContaining({ type: 'divider' }),
    ])
  })

  it('rejects Markdown constructs that need BlockNote parsing to preserve semantics', () => {
    const html = tryParseFastMarkdownBlocks('<aside>custom html</aside>')
    const referenceLink = tryParseFastMarkdownBlocks('[docs]: https://example.com')
    const image = tryParseFastMarkdownBlocks('![diagram](attachments/diagram.png)')

    expect(html.supported).toBe(false)
    expect(html.metrics.fallbackReason).toBe('html-block')
    expect(referenceLink.supported).toBe(false)
    expect(referenceLink.metrics.fallbackReason).toBe('reference-link')
    expect(image.supported).toBe(false)
    expect(image.metrics.fallbackReason).toBe('markdown-image')
  })

  it('emits BlockNote-compatible hrefs for external links in large-note blocks', () => {
    const result = tryParseFastMarkdownBlocks(
      '[Obsidian](https://obsidian.md/) and [Tolaria](https://tolaria.md/)',
    )
    const paragraph = result.blocks.at(0)

    expect(result.supported).toBe(true)
    expect(paragraph).toMatchObject({
      type: 'paragraph',
      content: [
        {
          type: 'link',
          href: 'https://obsidian.md/',
          content: [{ type: 'text', text: 'Obsidian', styles: {} }],
        },
        { type: 'text', text: ' and ', styles: {} },
        {
          type: 'link',
          href: 'https://tolaria.md/',
          content: [{ type: 'text', text: 'Tolaria', styles: {} }],
        },
      ],
    })
  })

  it('parses bare task-list markers as empty checklist blocks', () => {
    const markdown = [
      '> 工作项',
      '',
      '- [ ]',
      '',
      '> 非工作项',
      '',
      '- [x]',
    ].join('\n')

    const result = tryParseFastMarkdownBlocks(markdown)
    const checklistBlocks = result.blocks.filter(block => block.type === 'checkListItem')

    expect(result.supported).toBe(true)
    expect(checklistBlocks).toEqual([
      expect.objectContaining({ content: [], props: expect.objectContaining({ checked: false }) }),
      expect.objectContaining({ content: [], props: expect.objectContaining({ checked: true }) }),
    ])
  })

  it('uses the same parser result through the off-thread wrapper fallback in tests', async () => {
    const result = await tryParseFastMarkdownBlocksOffThread('# Title\n\nBody')

    expect(result.supported).toBe(true)
    expect(result.blocks).toEqual([
      expect.objectContaining({ type: 'heading' }),
      expect.objectContaining({ type: 'paragraph' }),
    ])
  })
})
