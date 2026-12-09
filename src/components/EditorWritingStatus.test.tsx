import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { markdownLanguage } from '@codemirror/lang-markdown'
import * as statisticsCounter from '../utils/writingStatisticsCounter'
import type { WritingStatistics } from '../utils/writingStatistics'
import { EditorWritingStatus } from './EditorWritingStatus'
import { WritingStatusProvider, WritingStatusSlot } from './WritingStatusPortal'

function Wrapper({ children }: { children: React.ReactNode }) {
  return <WritingStatusProvider><WritingStatusSlot />{children}</WritingStatusProvider>
}
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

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
    editor.state.doc = { content: { size: 9 }, textBetween: vi.fn(() => 'new words') }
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
    const rawView = { state: { doc: { toString: () => '# 中文 hello', sliceString: () => '中文' }, selection: { main: { anchor: 2, head: 4 } } } }
    Object.assign(host, { __cmView: rawView })
    root.appendChild(host)
    document.body.appendChild(root)
    const view = render(<EditorWritingStatus path="a" content="" rawMode ready={false} rootRef={{ current: root }} />, { wrapper: Wrapper })
    fireEvent.click(screen.getByRole('button', { name: 'Writing statistics' }))
    await waitFor(() => expect(screen.getByText(/Selection/)).toHaveTextContent('2 Han'))
    rawView.state.doc = { toString: () => '**changed** 中文', sliceString: () => 'changed' }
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

  it('keeps ready rich-editor statistics independent of Markdown parsing', async () => {
    const parse = vi.spyOn(markdownLanguage.parser, 'parse')
    const editor = { state: { doc: { content: { size: 8 }, textBetween: vi.fn(() => '你好 world') }, selection: { from: 0, to: 0 } } }
    const view = render(<EditorWritingStatus path="a" content={'# old **Markdown**\n'.repeat(100)} editor={editor} ready rawMode={false} />, { wrapper: Wrapper })

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('3 words'))
    expect(parse).not.toHaveBeenCalled()

    view.unmount()
    parse.mockRestore()
  })

  it('reuses full rich-document counts while moving or selecting text', async () => {
    const listeners = new Map<string, () => void>()
    const textBetween = vi.fn((from: number, to: number) => from === 0 && to === 8 ? '你好 world' : '你好')
    const editor = { state: { doc: { content: { size: 8 }, textBetween }, selection: { from: 0, to: 0 } }, on: (name: string, listener: () => void) => { listeners.set(name, listener) }, off: vi.fn() }
    render(<EditorWritingStatus path="a" content="old" editor={editor} ready rawMode={false} />, { wrapper: Wrapper })
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('3 words'))
    textBetween.mockClear()

    editor.state.selection = { from: 1, to: 3 }
    act(() => listeners.get('selectionUpdate')?.())
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('2 / 3 words'))
    expect(textBetween).not.toHaveBeenCalledWith(0, 8, '\n')

    textBetween.mockClear()
    editor.state.selection = { from: 4, to: 4 }
    act(() => listeners.get('transaction')?.())
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('3 words'))
    expect(textBetween).not.toHaveBeenCalled()
  })

  it('reuses raw-document counts on selection changes and ignores unrelated DOM mutations', async () => {
    const root = document.createElement('section')
    const host = document.createElement('div')
    host.dataset.testid = 'raw-editor-codemirror'
    const toString = vi.fn(() => '# 中文 hello')
    const rawView = { state: { doc: { toString, sliceString: (from: number, to: number) => '# 中文 hello'.slice(from, to) }, selection: { main: { anchor: 0, head: 0 } } } }
    Object.assign(host, { __cmView: rawView })
    root.appendChild(host)
    document.body.appendChild(root)
    const view = render(<EditorWritingStatus path="a" content="" rawMode ready={false} rootRef={{ current: root }} />, { wrapper: Wrapper })
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('3 words'))
    toString.mockClear()

    rawView.state.selection.main = { anchor: 2, head: 4 }
    fireEvent(document, new Event('selectionchange'))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('2 / 3 words'))
    expect(toString).not.toHaveBeenCalled()

    root.appendChild(document.createElement('span'))
    await act(async () => { await new Promise(resolve => requestAnimationFrame(resolve)) })
    expect(toString).not.toHaveBeenCalled()
    view.unmount()
    root.remove()
  })

  it('recounts unchanged source text when its Markdown interpretation changes', async () => {
    const view = render(<EditorWritingStatus path="a" content="**word**" ready={false} rawMode={false} />, { wrapper: Wrapper })
    fireEvent.click(screen.getByRole('button', { name: 'Writing statistics' }))
    await waitFor(() => expect(screen.getByText(/Note:/)).toHaveTextContent('4 characters'))
    view.rerender(<EditorWritingStatus path="a" content="**word**" plainText ready={false} rawMode={false} />)
    await waitFor(() => expect(screen.getByText(/Note:/)).toHaveTextContent('8 characters'))
  })

  it('coalesces a typing burst before reading the full rich document', async () => {
    vi.useFakeTimers()
    const listeners = new Map<string, () => void>()
    const textBetween = vi.fn(() => 'initial')
    const editor = { state: { doc: { content: { size: 7 }, textBetween }, selection: { from: 0, to: 0 } }, on: (name: string, listener: () => void) => { listeners.set(name, listener) }, off: vi.fn() }
    const view = render(<EditorWritingStatus path="a" content="old" editor={editor} ready rawMode={false} />, { wrapper: Wrapper })
    await act(async () => { await vi.advanceTimersByTimeAsync(230) })
    expect(textBetween).toHaveBeenCalledOnce()
    textBetween.mockClear()

    for (let i = 0; i < 5; i += 1) {
      editor.state.doc = { content: { size: 9 }, textBetween }
      textBetween.mockReturnValue('new words')
      act(() => listeners.get('transaction')?.())
      await act(async () => { await vi.advanceTimersByTimeAsync(40) })
    }
    expect(textBetween).not.toHaveBeenCalled()
    await act(async () => { await vi.advanceTimersByTimeAsync(200) })
    expect(textBetween).toHaveBeenCalledOnce()
    expect(screen.getByRole('status')).toHaveTextContent('2 words')
    view.unmount()
  })

  it('cancels old-note statistics and ignores results after a note switch or unmount', async () => {
    vi.useFakeTimers()
    const pending: Array<{ signal?: AbortSignal; resolve: (statistics: WritingStatistics) => void }> = []
    vi.spyOn(statisticsCounter, 'countWritingTextAsync').mockImplementation((_source, _markdown, signal) => new Promise(resolve => { pending.push({ signal, resolve }) }))
    const view = render(<EditorWritingStatus path="a" content="old" plainText ready={false} rawMode={false} />, { wrapper: Wrapper })
    await act(async () => { await vi.advanceTimersByTimeAsync(230) })
    view.rerender(<EditorWritingStatus path="b" content="new words" plainText ready={false} rawMode={false} />)
    await act(async () => { await vi.advanceTimersByTimeAsync(230) })
    expect(pending[0].signal?.aborted).toBe(true)
    await act(async () => {
      pending[1].resolve({ characters: 8, han: 0, words: 2 })
      pending[0].resolve({ characters: 3, han: 0, words: 1 })
    })
    expect(screen.getByRole('status')).toHaveTextContent('2 words')
    view.unmount()
    expect(pending[1].signal?.aborted).toBe(true)
  })
})
