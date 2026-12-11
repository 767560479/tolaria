import integrityMarkdown from '../test/fixtures/markdown-integrity.md?raw'
import { describe, expect, it } from 'vitest'
import { BlockNoteEditor } from '@blocknote/core'
import { schema } from '../components/editorSchema'
import { syncActiveTabIntoRawBuffer } from '../components/editorRawModeSync'
import { installRichEditorMarkdownSerializer, serializeRichEditorDocumentToMarkdown } from '../utils/richEditorMarkdown'
import { resolveBlocksForTarget } from './editorBlockResolution'

const source = integrityMarkdown
const path = '/vault/integrity.md'

async function loadedEditor() {
  const editor = BlockNoteEditor.create({ schema })
  installRichEditorMarkdownSerializer(editor)
  const { blocks } = await resolveBlocksForTarget({ editor, cache: new Map(), content: source, targetPath: path })
  editor.replaceBlocks(editor.document, blocks)
  return editor
}

describe('real editor Markdown source integrity', () => {
  it('changes one shared reference link without corrupting its token or the other link', async () => {
    const referenceSource = '[first][id] [second][id]\r\n\r\n[id]: https://example.com\r\n'
    const editor = BlockNoteEditor.create({ schema })
    installRichEditorMarkdownSerializer(editor)
    const referencePath = '/vault/references.md'
    const { blocks } = await resolveBlocksForTarget({ editor, cache: new Map(), content: referenceSource, targetPath: referencePath })
    editor.replaceBlocks(editor.document, blocks)
    const first = editor.document[0]
    if (!Array.isArray(first.content)) throw new Error('Expected inline content')
    let changed = false
    editor.updateBlock(first, { content: first.content.map(item => {
      if (item.type !== 'link' || changed) return item
      changed = true
      return { ...item, href: 'https://other.com' }
    }) })

    const saved = serializeRichEditorDocumentToMarkdown({ editor, tabContent: referenceSource, notePath: referencePath })
    expect(saved).toBe('[first](https://other.com) [second][id]\r\n\r\n[id]: https://example.com\r\n')
    expect(serializeRichEditorDocumentToMarkdown({ editor, tabContent: referenceSource, notePath: referencePath })).toBe(saved)
    expect(serializeRichEditorDocumentToMarkdown({ editor, tabContent: saved, notePath: referencePath })).toBe(saved)
  })

  it('matches a formatted entity reference label through the actual parser and serializer', async () => {
    const referenceSource = '[__A &amp; B__][id] [second][id]\n\n[id]: https://example.com\n'
    const editor = BlockNoteEditor.create({ schema })
    installRichEditorMarkdownSerializer(editor)
    const referencePath = '/vault/reference-label.md'
    const { blocks } = await resolveBlocksForTarget({ editor, cache: new Map(), content: referenceSource, targetPath: referencePath })
    editor.replaceBlocks(editor.document, blocks)
    const first = editor.document[0]
    if (!Array.isArray(first.content)) throw new Error('Expected inline content')
    let changed = false
    editor.updateBlock(first, { content: first.content.map(item => {
      if (item.type !== 'link' || changed) return item
      changed = true
      return { ...item, href: 'https://other.com' }
    }) })
    const saved = serializeRichEditorDocumentToMarkdown({ editor, tabContent: referenceSource, notePath: referencePath })
    expect(saved).toBe('[**A & B**](https://other.com) [second][id]\n\n[id]: https://example.com\n')
  })

  it('keeps source baselines isolated between editor panes and note paths', async () => {
    const left = await loadedEditor()
    const right = await loadedEditor()
    const otherPath = '/vault/other.md'
    const otherSource = 'Other &lt;value&gt;\r\n\r\n* Original\r\n'
    const resolved = await resolveBlocksForTarget({ editor: right, cache: new Map(), content: otherSource, targetPath: otherPath })
    right.replaceBlocks(right.document, resolved.blocks)

    const first = left.document[0]
    if (!Array.isArray(first.content)) throw new Error('Expected inline content')
    left.updateBlock(first, { content: first.content.map(item => item.type === 'text'
      ? { ...item, text: item.text.replace('Inline code:', 'Inline codes:') }
      : item) })

    const request = { editor: left, tabContent: source, notePath: path }
    const firstAttempt = serializeRichEditorDocumentToMarkdown(request)
    // Retrying a failed disk write still receives the unacknowledged source revision.
    expect(serializeRichEditorDocumentToMarkdown(request)).toBe(firstAttempt)
    expect(firstAttempt).toBe(source.replace('Inline code:', 'Inline codes:'))
    expect(serializeRichEditorDocumentToMarkdown({ editor: right, tabContent: otherSource, notePath: otherPath })).toBe(otherSource)

    const reopened = await resolveBlocksForTarget({ editor: left, cache: new Map(), content: otherSource, targetPath: otherPath })
    left.replaceBlocks(left.document, reopened.blocks)
    expect(serializeRichEditorDocumentToMarkdown({ editor: left, tabContent: otherSource, notePath: otherPath })).toBe(otherSource)
  })

  it('preserves the original source after editing one rich-editor character', async () => {
    const editor = await loadedEditor()
    const first = editor.document[0]
    const content = first.content
    if (!Array.isArray(content)) throw new Error('Expected inline content')
    const edited = content.map(item => item.type === 'text'
      ? { ...item, text: item.text.replace('Inline code:', 'Inline codes:') }
      : item)
    editor.updateBlock(first, { content: edited })
    expect(serializeRichEditorDocumentToMarkdown({ editor, tabContent: source, notePath: path }))
      .toBe(source.replace('Inline code:', 'Inline codes:'))
  })

  it('seeds raw mode from the real source and keeps code spans out of wikilink nodes', async () => {
    const editor = await loadedEditor()
    const rawLatestContentRef = { current: null as string | null }
    expect(syncActiveTabIntoRawBuffer({
      editor,
      activeTabPath: path,
      activeTabContent: source,
      editorContentPath: path,
      rawLatestContentRef,
    })).toBe(source)
    expect(rawLatestContentRef.current).toBe(source)
    expect(editor.document[0].content).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'wikilink' }),
    ]))
  })
  it('preserves source through repeated saves, undo and raw re-entry', async () => {
    const editor = await loadedEditor()
    const first = editor.document[0]
    const content = first.content
    if (!Array.isArray(content)) throw new Error('Expected inline content')
    const edited = content.map(item => item.type === 'text'
      ? { ...item, text: item.text.replace('Inline code:', 'Inline codes:') }
      : item)
    editor.updateBlock(first, { content: edited })
    const saved = serializeRichEditorDocumentToMarkdown({ editor, tabContent: source, notePath: path })
    expect(serializeRichEditorDocumentToMarkdown({ editor, tabContent: saved, notePath: path })).toBe(saved)
    editor.updateBlock(first, { content })
    expect(serializeRichEditorDocumentToMarkdown({ editor, tabContent: saved, notePath: path })).toBe(source)
    expect(syncActiveTabIntoRawBuffer({ editor, activeTabPath: path, activeTabContent: source,
      editorContentPath: path, rawLatestContentRef: { current: null } })).toBe(source)
  })

  it('preserves a raw edit after reparsing into rich mode', async () => {
    const editor = await loadedEditor()
    const rawEdited = source.replace('Entity:', 'Entities:')
    const resolved = await resolveBlocksForTarget({ editor, cache: new Map(), content: rawEdited, targetPath: path })
    editor.replaceBlocks(editor.document, resolved.blocks)
    expect(serializeRichEditorDocumentToMarkdown({ editor, tabContent: rawEdited, notePath: path })).toBe(rawEdited)
  })

  it('keeps original body bytes when frontmatter properties change', async () => {
    const editor = await loadedEditor()
    const withProperties = `---\nstatus: done\n---\n${source}`
    expect(serializeRichEditorDocumentToMarkdown({ editor, tabContent: withProperties, notePath: path }))
      .toBe(withProperties)
  })

})
