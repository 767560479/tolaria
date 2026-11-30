import { useState } from 'react'
import { trackEvent } from '../lib/telemetry'
import { mermaidFenceSource } from '../utils/mermaidMarkdown'
import { normalizeTimelinePeriodLabelsForRender } from '../utils/mermaidSource'
import { dispatchRichEditorExternalChange } from './editorExternalChangeEvents'
import { MermaidDiagram } from './MermaidDiagram'
import { SourceBlockDialog } from './SourceBlockDialog'
import { applyMermaidSource } from './sourceBlockUpdates'

interface MermaidBlockEditorProps {
  block: { id: string; props: { diagram: string; source: string } }
  editor: Parameters<typeof applyMermaidSource>[0] & { domElement?: EventTarget | null; focus?: () => void }
}

async function validateMermaid(source: string): Promise<boolean> {
  if (!source.trim()) return false
  try {
    const { default: mermaid } = await import('mermaid')
    return await mermaid.parse(normalizeTimelinePeriodLabelsForRender(source), { suppressErrors: true }) !== false
  } catch { return false }
}

export function MermaidBlockEditor({ block, editor }: MermaidBlockEditorProps) {
  const [editing, setEditing] = useState(false)
  const close = () => { setEditing(false); editor.focus?.() }
  const apply = (draft: string, original: string) => {
    if (!applyMermaidSource(editor, block.id, original, draft)) return false
    if (draft !== original) {
      dispatchRichEditorExternalChange(editor, editor.domElement ?? undefined)
      trackEvent('editor_source_block_edited', { kind: 'mermaid' })
    }
    return true
  }
  return (
    <>
      <MermaidDiagram diagram={block.props.diagram} source={block.props.source} onEditSource={() => setEditing(true)} />
      {editing && <SourceBlockDialog key={block.id} kind="mermaid" source={block.props.diagram} onApply={apply} onClose={close} validate={validateMermaid} renderPreview={draft => <MermaidDiagram diagram={draft} source={mermaidFenceSource({ diagram: draft })} hideSourceAction />} />}
    </>
  )
}
