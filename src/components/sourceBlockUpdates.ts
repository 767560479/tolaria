import { mermaidFenceSource } from '../utils/mermaidMarkdown'
import { normalizeHtmlBlockHeight, normalizeHtmlBlockScripts } from '../utils/htmlBlockMarkdown'
import { isStaleBlockReferenceError } from './richEditorRecoveryClassifier'

interface SourceBlockEditor<Update> {
  getBlock: (id: string) => unknown
  updateBlock: (id: string, update: Update) => unknown
}

type MermaidUpdate = { type: 'mermaidBlock'; props: { diagram: string; source: string } }
type HtmlUpdate = { type: 'htmlBlock'; props: { html: string; height: string; scripts: 'blocked' | 'sandboxed' } }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function liveProps(getBlock: (id: string) => unknown, id: string, type: string): Record<string, unknown> | null {
  const block = getBlock(id)
  return isRecord(block) && block.id === id && block.type === type && isRecord(block.props) ? block.props : null
}

function ignoreRemovedBlock(operation: () => boolean): boolean {
  try { return operation() } catch (error) {
    if (isStaleBlockReferenceError(error)) return false
    throw error
  }
}

export function applyMermaidSource(editor: SourceBlockEditor<MermaidUpdate>, id: string, original: string, draft: string): boolean {
  return ignoreRemovedBlock(() => {
    const props = liveProps(blockId => editor.getBlock(blockId), id, 'mermaidBlock')
    if (!props || props.diagram !== original) return false
    if (draft !== original) editor.updateBlock(id, {
      type: 'mermaidBlock', props: { diagram: draft, source: mermaidFenceSource({ diagram: draft }) },
    })
    return true
  })
}

export function applyHtmlSource(editor: SourceBlockEditor<HtmlUpdate>, id: string, original: string, draft: string): boolean {
  return ignoreRemovedBlock(() => {
    const props = liveProps(blockId => editor.getBlock(blockId), id, 'htmlBlock')
    if (!props || props.html !== original) return false
    if (draft !== original) editor.updateBlock(id, {
      type: 'htmlBlock', props: { html: draft, height: normalizeHtmlBlockHeight(props.height), scripts: normalizeHtmlBlockScripts(props.scripts) },
    })
    return true
  })
}
