import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MermaidBlockEditor } from './MermaidBlockEditor'

vi.mock('../hooks/useAppPreferences', () => ({ useAppLocale: () => 'en' }))
const mermaid = vi.hoisted(() => ({ initialize: vi.fn(), parse: vi.fn(), render: vi.fn() }))
vi.mock('mermaid', () => ({ default: mermaid }))

function setup() {
  const block = { id: 'diagram', type: 'mermaidBlock', props: { source: '```mermaid\ngraph LR\nA-->B\n```', diagram: 'graph LR\nA-->B' } }
  const updateBlock = vi.fn()
  const editor = { getBlock: () => block, updateBlock, focus: vi.fn() }
  render(<MermaidBlockEditor block={block} editor={editor} />)
  return { block, editor }
}

describe('MermaidBlockEditor', () => {
  beforeEach(() => {
    mermaid.parse.mockResolvedValue({ diagramType: 'flowchart-v2' })
    mermaid.render.mockResolvedValue({ svg: '<svg><text>Preview</text></svg>' })
  })

  it('opens a source dialog and applies valid edits without raw-mode commands', async () => {
    const { editor } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Edit source' }))
    fireEvent.change(screen.getByTestId('source-block-input'), { target: { value: 'graph TD\nA-->C' } })
    expect(editor.updateBlock).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('source-block-apply'))
    await waitFor(() => expect(editor.updateBlock).toHaveBeenCalledWith('diagram', expect.objectContaining({ props: expect.objectContaining({ diagram: 'graph TD\nA-->C' }) })))
    expect(screen.queryByTestId('source-block-input')).not.toBeInTheDocument()
  })

  it('keeps invalid source in the dialog for correction', async () => {
    mermaid.parse.mockResolvedValue(false)
    const { editor } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Edit source' }))
    fireEvent.change(screen.getByTestId('source-block-input'), { target: { value: 'invalid' } })
    fireEvent.click(screen.getByTestId('source-block-apply'))
    expect(await screen.findByRole('alert')).toHaveTextContent('invalid')
    expect(screen.getByTestId('source-block-input')).toHaveValue('invalid')
    expect(editor.updateBlock).not.toHaveBeenCalled()
  })

  it('refuses to overwrite a source changed by another edit', async () => {
    const { block, editor } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Edit source' }))
    block.props.diagram = 'graph LR\nExternal-->Change'
    fireEvent.click(screen.getByTestId('source-block-apply'))
    expect(await screen.findByRole('alert')).toHaveTextContent('changed or was removed')
    expect(editor.updateBlock).not.toHaveBeenCalled()
  })

  it('applies timeline clock labels using preview-compatible validation while preserving raw source', async () => {
    mermaid.parse.mockImplementation(async (source: string) => source.includes('08:00') ? false : { diagramType: 'timeline' })
    const { editor } = setup()
    const originalSource = 'timeline\n08:00 : Wake up'
    fireEvent.click(screen.getByRole('button', { name: 'Edit source' }))
    fireEvent.change(screen.getByTestId('source-block-input'), { target: { value: originalSource } })
    fireEvent.click(screen.getByTestId('source-block-apply'))
    await waitFor(() => expect(editor.updateBlock).toHaveBeenCalledWith('diagram', expect.objectContaining({ props: expect.objectContaining({ diagram: originalSource }) })))
    expect(mermaid.parse).toHaveBeenCalledWith('timeline\n08&#58;00 : Wake up', { suppressErrors: true })
  })
})
