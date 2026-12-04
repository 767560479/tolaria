import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { EditorWritingStatus } from './EditorWritingStatus'
import { WritingStatusProvider, WritingStatusSlot } from './WritingStatusPortal'

function Wrapper({ children }: { children: React.ReactNode }) {
  return <WritingStatusProvider><WritingStatusSlot />{children}</WritingStatusProvider>
}

describe('EditorWritingStatus', () => {
  it('updates full and selected rich text from editor events', async () => {
    const listeners = new Map<string, () => void>()
    const editor = { state: { doc: { content: { size: 11 }, textBetween: vi.fn(() => '你好 world') }, selection: { from: 0, to: 0 } }, on: (name: string, listener: () => void) => { listeners.set(name, listener) }, off: vi.fn() }
    const view = render(<EditorWritingStatus path="a" content="old" editor={editor} ready rawMode={false} />, { wrapper: Wrapper })
    fireEvent.click(screen.getByRole('button', { name: 'Writing statistics' }))
    await waitFor(() => expect(screen.getByText(/Note:/)).toHaveTextContent('2 Han'))
    editor.state.selection = { from: 1, to: 3 }
    editor.state.doc.textBetween.mockImplementation((...args: unknown[]) => args[1] === 3 ? '你好' : '你好 world')
    act(() => listeners.get('selectionUpdate')?.())
    await waitFor(() => expect(screen.getByText(/Selection/)).toHaveTextContent('0 words'))
    editor.state.doc.textBetween.mockReturnValue('new words')
    act(() => listeners.get('transaction')?.())
    await waitFor(() => expect(screen.getByText(/Note:/)).toHaveTextContent('2 words'))
    expect(screen.getByRole('status')).toHaveTextContent('2 / 2 words')
    view.unmount()
    expect(editor.off).toHaveBeenCalled()
  })
  it('reads raw text and selection only from its own pane and resets on note change', async () => {
    const root = document.createElement('section')
    const host = document.createElement('div')
    host.dataset.testid = 'raw-editor-codemirror'
    const rawView = { state: { doc: { toString: () => '# 中文 hello' }, selection: { main: { anchor: 2, head: 4 } } } }
    Object.assign(host, { __cmView: rawView })
    root.appendChild(host)
    document.body.appendChild(root)
    const view = render(<EditorWritingStatus path="a" content="" rawMode ready={false} rootRef={{ current: root }} />, { wrapper: Wrapper })
    fireEvent.click(screen.getByRole('button', { name: 'Writing statistics' }))
    await waitFor(() => expect(screen.getByText(/Selection/)).toHaveTextContent('2 Han'))
    rawView.state.doc.toString = () => '**changed** 中文'
    fireEvent.input(root)
    await waitFor(() => expect(screen.getByText(/Note:/)).toHaveTextContent('9 characters'))
    rawView.state.selection.main = { anchor: 0, head: 0 }
    fireEvent(document, new Event('selectionchange'))
    fireEvent.keyUp(root)
    await waitFor(() => expect(screen.queryByText(/Selection/)).not.toBeInTheDocument())
    view.rerender(<EditorWritingStatus path="b" content="literal **hello**" plainText rawMode={false} ready={false} />)
    await waitFor(() => expect(screen.getByText(/Note:/)).toHaveTextContent('16 characters'))
    root.remove()
  })
})
