import { useLayoutEffect } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { dispatchConfirmedNoteRename } from '../utils/confirmedNoteRename'
import { SplitEditor, type PaneOptions } from './SplitEditor'
import type { EditorProps } from './Editor'
import type { VaultEntry } from '../types'
vi.mock('./EditorTabBar', () => ({ EditorTabBar: ({ actions }: { actions?: React.ReactNode }) => <div>{actions}</div> }))
vi.mock('./ui/select', () => ({
  Select: ({ children, onValueChange }: { children: React.ReactNode; onValueChange: (path: string) => void }) => <div onClick={() => onValueChange('/b.md')}>{children}</div>,
  SelectContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SelectItem: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  SelectTrigger: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  SelectValue: () => <span>choose</span>,
}))
vi.mock('../lib/telemetry', () => ({ trackEvent: vi.fn() }))
const raw = vi.fn()
const rich = vi.fn()
const find = vi.fn()
function Pane({ isConflicted, activeTabPath, flushPendingEditorContentRef, flushPendingRawContentRef, findInNoteRef }: EditorProps & PaneOptions) {
  useLayoutEffect(() => {
    if (flushPendingEditorContentRef) flushPendingEditorContentRef.current = path => { if (path === activeTabPath) rich(path) }
    if (flushPendingRawContentRef) flushPendingRawContentRef.current = path => { if (path === activeTabPath) raw(path) }
    if (findInNoteRef) findInNoteRef.current = () => find(activeTabPath)
  }, [activeTabPath, flushPendingEditorContentRef, flushPendingRawContentRef, findInNoteRef])
  return <div data-conflicted={isConflicted === true} data-testid={activeTabPath ?? 'empty'}>{activeTabPath}</div>
}
const entry = (path: string) => ({ path, title: path, filename: path, fileKind: 'markdown' }) as VaultEntry
function props(): EditorProps {
  return { activeTabPath: '/a.md', tabs: ['/a.md', '/b.md'].map(path => ({ entry: entry(path), content: path })), entries: [], onNavigateWikilink: vi.fn(), inspectorCollapsed: true, onToggleInspector: vi.fn(), inspectorWidth: 200, onInspectorResize: vi.fn(), inspectorEntry: null, inspectorContent: null, gitHistory: [], onSwitchTab: vi.fn(), flushPendingEditorContentRef: { current: null }, flushPendingRawContentRef: { current: null }, findInNoteRef: { current: null } }
}
describe('SplitEditor ownership', () => {
  it('opens a distinct note reusing an old path after parent confirms a rename', async () => {
    const options = { ...props(), vaultPath: '/' }
    const view = render(<SplitEditor props={options} PaneComponent={Pane} />)
    await act(async () => { await Promise.resolve() })
    act(() => dispatchConfirmedNoteRename({ oldPath: '/a.md', newPath: '/a2.md', oldVault: '/', newVault: '/' }))
    const renamedTabs = [{ entry: entry('/a2.md'), content: 'renamed' }, options.tabs[1]]
    view.rerender(<SplitEditor props={{ ...options, activeTabPath: '/a2.md', tabs: renamedTabs }} PaneComponent={Pane} />)
    await act(async () => { await Promise.resolve() })
    view.rerender(<SplitEditor props={{ ...options, tabs: [...renamedTabs, { entry: entry('/a.md'), content: 'distinct' }] }} PaneComponent={Pane} />)
    await act(async () => { await Promise.resolve() })
    expect(screen.getByTestId('/a.md')).toBeInTheDocument()
    act(() => options.findInNoteRef?.current?.())
    expect(find).toHaveBeenLastCalledWith('/a.md')
  })
  it('never mounts an old note under the new vault during scope reconciliation', async () => {
    const mounted: string[] = []
    function ScopedPane(options: EditorProps & PaneOptions) {
      mounted.push(`${options.vaultPath}:${options.activeTabPath}`)
      return <Pane {...options} />
    }
    const options = { ...props(), vaultPath: '/old' }
    const view = render(<SplitEditor props={options} PaneComponent={ScopedPane} />)
    await act(async () => { await Promise.resolve() })
    view.rerender(<SplitEditor props={{ ...options, vaultPath: '/new', activeTabPath: '/new/c.md', tabs: [{ entry: entry('/new/c.md'), content: 'c' }] }} PaneComponent={ScopedPane} />)
    await act(async () => { await Promise.resolve() })
    expect(mounted).not.toContain('/new:/a.md')
    expect(mounted).toContain('/new:/new/c.md')
  })
  it('keeps chained background renames in their original pane and preserves command focus', async () => {
    const options = { ...props(), vaultPath: '/' }
    const view = render(<SplitEditor props={options} PaneComponent={Pane} />)
    fireEvent.click(screen.getByText('choose'))
    view.rerender(<SplitEditor props={{ ...options, activeTabPath: '/b.md' }} PaneComponent={Pane} />)
    await act(async () => { await Promise.resolve() })
    const originalPane = screen.getByTestId('/a.md').parentElement
    act(() => {
      dispatchConfirmedNoteRename({ oldPath: '/a.md', newPath: '/a2.md', oldVault: '/', newVault: '/' })
      dispatchConfirmedNoteRename({ oldPath: '/a2.md', newPath: '/a3.md', oldVault: '/', newVault: '/' })
    })
    await act(async () => { await Promise.resolve() })
    expect(screen.getByTestId('/a3.md').parentElement).toBe(originalPane)
    act(() => options.findInNoteRef?.current?.())
    expect(find).toHaveBeenLastCalledWith('/b.md')
    view.rerender(<SplitEditor props={{ ...options, activeTabPath: '/b.md', tabs: [{ entry: entry('/a3.md'), content: 'a' }, options.tabs[1]] }} PaneComponent={Pane} />)
    await act(async () => { await Promise.resolve() })
    expect(screen.getByTestId('/a3.md').parentElement).toBe(originalPane)
  })
  it('limits destructive conflict state to the focused matching app path', () => {
    const options = { ...props(), isConflicted: true }
    render(<SplitEditor props={options} PaneComponent={Pane} />)
    fireEvent.click(screen.getByText('choose'))
    expect(screen.getByTestId('/b.md')).toHaveAttribute('data-conflicted', 'false')
    expect(screen.getByTestId('/a.md')).toHaveAttribute('data-conflicted', 'false')
  })
  it('retains a confirmed background rename until tabs materialize and ignores another vault', async () => {
    const options = { ...props(), vaultPath: '/' }
    const view = render(<SplitEditor props={options} PaneComponent={Pane} />)
    fireEvent.click(screen.getByText('choose'))
    act(() => dispatchConfirmedNoteRename({ oldPath: '/a.md', newPath: '/a2.md', oldVault: '/other', newVault: '/other' }))
    expect(screen.getByTestId('/a.md')).toBeInTheDocument()
    act(() => dispatchConfirmedNoteRename({ oldPath: '/a.md', newPath: '/a2.md', oldVault: '/', newVault: '/' }))
    await act(async () => { await Promise.resolve() })
    expect(screen.getByTestId('/a2.md')).toBeInTheDocument()
    view.rerender(<SplitEditor props={{ ...options, activeTabPath: '/b.md', tabs: [{ entry: entry('/a2.md'), content: 'a' }, options.tabs[1]] }} PaneComponent={Pane} />)
    await act(async () => { await Promise.resolve() })
    expect(screen.getByTestId('/a2.md')).toBeInTheDocument()
    expect(screen.getByTestId('/b.md')).toBeInTheDocument()
  })
  it('temporarily enters focus presentation without changing persistent panel settings', () => {
    const options = props()
    const view = render(<SplitEditor props={options} PaneComponent={Pane} />)
    const paneBefore = screen.getByTestId('/a.md')
    fireEvent.click(screen.getByRole('button', { name: 'Enter focus mode' }))
    expect(view.container.querySelector('[data-writing-focus="true"]')).toBeInTheDocument()
    expect(options.onToggleInspector).not.toHaveBeenCalled()
    expect(screen.getByTestId('/a.md')).toBe(paneBefore)
    fireEvent.keyDown(screen.getByRole('button', { name: 'Exit focus mode' }), { key: 'Escape', isComposing: true })
    expect(view.container.querySelector('[data-writing-focus="true"]')).toBeInTheDocument()
    fireEvent.keyDown(screen.getByRole('button', { name: 'Exit focus mode' }), { key: 'Escape' })
    expect(view.container.querySelector('[data-writing-focus="true"]')).not.toBeInTheDocument()
    expect(screen.getByTestId('/a.md')).toBe(paneBefore)
  })
  it('flushes both buffers by path and routes commands synchronously with focus', () => {
    const options = props()
    render(<SplitEditor props={options} PaneComponent={Pane} />)
    fireEvent.click(screen.getByText('choose'))
    expect(screen.getByTestId('/a.md')).toBeInTheDocument()
    expect(screen.getByTestId('/b.md')).toBeInTheDocument()
    act(() => options.findInNoteRef?.current?.())
    expect(find).toHaveBeenLastCalledWith('/b.md')
    fireEvent.pointerDown(screen.getByTestId('/a.md'))
    act(() => options.findInNoteRef?.current?.())
    expect(find).toHaveBeenLastCalledWith('/a.md')
    rich.mockClear(); raw.mockClear()
    act(() => { options.flushPendingEditorContentRef?.current?.('/b.md'); options.flushPendingRawContentRef?.current?.('/a.md') })
    expect(rich).toHaveBeenCalledExactlyOnceWith('/b.md')
    expect(raw).toHaveBeenCalledExactlyOnceWith('/a.md')
    fireEvent.click(screen.getByRole('button', { name: 'Close split' }))
    expect(screen.queryByTestId('/b.md')).not.toBeInTheDocument()
    expect(options.tabs).toHaveLength(2)
  })
})
