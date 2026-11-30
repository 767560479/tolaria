import DOMPurify from 'dompurify'
import { DOMParser } from '@tiptap/pm/model'
import type { BlockNoteEditor, BlockSchema, InlineContentSchema, StyleSchema } from '@blocknote/core'
export type MarkdownSliceEditor = Pick<BlockNoteEditor<BlockSchema, InlineContentSchema, StyleSchema>, '_tiptapEditor' | 'tryParseMarkdownToBlocks' | 'blocksToFullHTML'>
export function parseEditorMarkdownSlice(editor: MarkdownSliceEditor, text: string) {
  const blocks = editor.tryParseMarkdownToBlocks(text)
  const host = document.createElement('div')
  host.append(DOMPurify.sanitize(editor.blocksToFullHTML(blocks), { RETURN_DOM_FRAGMENT: true }))
  return DOMParser.fromSchema(editor._tiptapEditor.schema).parseSlice(host)
}
