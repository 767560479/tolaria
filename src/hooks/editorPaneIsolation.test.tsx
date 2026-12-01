import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { clearEditorDomSelection } from './editorDomSelection'
import { useEditorMountState } from './editorTabSwapLifecycle'
import { applyBlocksToEditor } from './editorContentSwapApply'
import { createSwapToken, shouldAbortSwap } from './editorSwapToken'

afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks() })
function pane() {
  const root = document.createElement('div')
  const container = document.createElement('div')
  container.className = 'editor__blocknote-container'
  const editable = document.createElement('div')
  editable.contentEditable = 'true'; editable.tabIndex = 0; editable.textContent = 'keep selection'
  container.append(editable); root.append(container); document.body.append(root)
  return { root, container, editable }
}
it('does not clear or blur a selection in the other pane', () => {
  const a = pane(); const b = pane()
  b.editable.focus()
  const range = document.createRange(); range.selectNodeContents(b.editable)
  window.getSelection()?.removeAllRanges(); window.getSelection()?.addRange(range)
  const clear = clearEditorDomSelection as (root: ParentNode) => void
  clear(a.root)
  expect(document.activeElement).toBe(b.editable)
  expect(window.getSelection()?.toString()).toBe('keep selection')
})
it('invalidates both queued mount work and async swap generations on unmount', async () => {
  let onMount = () => {}
  const editor = { onMount: (callback: () => void) => { onMount = callback; return () => {} } }
  const mounted = { current: false }; const swap = vi.fn()
  const pending = { current: swap as (() => void) | null }; const sequence = { current: 4 }
  const useMount = useEditorMountState as (...args: unknown[]) => void
  const view = renderHook(() => useMount(editor, mounted, pending, sequence))
  act(() => onMount())
  view.unmount()
  await act(async () => { await Promise.resolve() })
  expect(mounted.current).toBe(false)
  expect(pending.current).toBeNull()
  expect(sequence.current).toBe(5)
  expect(swap).not.toHaveBeenCalled()
})
it('handles BlockNote mount subscriptions that return no cleanup and ignores later mounts', () => {
  let onMount = () => {}
  const editor = { onMount: (callback: () => void) => { onMount = callback } }
  const mounted = { current: false }
  const pending = { current: null as (() => void) | null }
  const sequence = { current: 1 }
  const useMount = useEditorMountState as (...args: unknown[]) => void
  const view = renderHook(() => useMount(editor, mounted, pending, sequence))
  act(() => onMount())
  expect(mounted.current).toBe(true)
  expect(() => view.unmount()).not.toThrow()
  act(() => onMount())
  expect(mounted.current).toBe(false)
  expect(sequence.current).toBe(2)
})
it('restores only its own scroll container after applying content', () => {
  const a = pane(); const b = pane()
  a.container.scrollTop = 17; b.container.scrollTop = 24
  const editor = { domElement: b.editable, document: [{ id: 'old' }], replaceBlocks: vi.fn(), _tiptapEditor: { state: { doc: {} }, commands: { setTextSelection: vi.fn() } } }
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { callback(0); return 1 })
  applyBlocksToEditor({ editor: editor as never, blocks: [{ id: 'new', type: 'paragraph' }], editorContentPathRef: { current: null }, scrollTop: 80, suppressChangeRef: { current: false }, targetPath: 'b.md' })
  expect(a.container.scrollTop).toBe(17)
  expect(b.container.scrollTop).toBe(80)
})
it.each(['unmount', 'new document'])('ignores an already queued content commit after %s', reason => {
  const a = pane(); let frame: FrameRequestCallback = () => {}
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { frame = callback; return 1 })
  const tiptap = { isDestroyed: false, state: { doc: {} }, commands: { setTextSelection: vi.fn() } }
  const editor = { domElement: a.editable, document: [{ id: 'old' }], replaceBlocks: vi.fn(), _tiptapEditor: tiptap }
  const path = { current: null as string | null }
  applyBlocksToEditor({ editor: editor as never, blocks: [{ id: 'new', type: 'paragraph' }], editorContentPathRef: path, scrollTop: 80, suppressChangeRef: { current: false }, targetPath: 'old.md' })
  if (reason === 'unmount') tiptap.isDestroyed = true
  else tiptap.state.doc = {}
  frame(0)
  expect(path.current).toBeNull()
  expect(a.container.scrollTop).toBe(0)
})

it.each(['normalization', 'view remount'])('finishes a current owned swap during %s', reason => {
  const a = pane(); let frame: FrameRequestCallback = () => {}
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { frame = callback; return 1 })
  const tiptap = { isDestroyed: false, state: { doc: {} }, commands: { setTextSelection: vi.fn() } }
  const editor = { domElement: a.editable, document: [{ id: 'old' }], replaceBlocks: vi.fn(), _tiptapEditor: tiptap }
  const path = { current: null as string | null }; const suppressed = { current: false }
  applyBlocksToEditor({ editor: editor as never, blocks: [{ id: 'new', type: 'paragraph' }], editorContentPathRef: path, scrollTop: 80, suppressChangeRef: suppressed, targetPath: 'b.md', shouldAbort: () => false })
  if (reason === 'normalization') tiptap.state.doc = {}
  else tiptap.isDestroyed = true
  frame(0)
  expect(path.current).toBe('b.md')
  expect(suppressed.current).toBe(false)
  expect(a.container.scrollTop).toBe(0)
})

it.each(['new swap', 'unmount'])('does not acknowledge an owned commit invalidated by %s', reason => {
  const a = pane(); let frame: FrameRequestCallback = () => {}
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { frame = callback; return 1 })
  const editor = { onMount: () => {}, domElement: a.editable, document: [{ id: 'old' }], replaceBlocks: vi.fn(), _tiptapEditor: { isDestroyed: false, state: { doc: {} }, commands: { setTextSelection: vi.fn() } } }
  const sequence = { current: 0 }; const path = { current: null as string | null }; const suppressed = { current: false }
  const pending = { current: null as (() => void) | null }
  const useMount = useEditorMountState as (...args: unknown[]) => void
  const view = renderHook(() => useMount(editor, { current: true }, pending, sequence))
  const token = createSwapToken(sequence, 'old.md', 'old content')
  const shouldAbort = () => shouldAbortSwap({ prevActivePathRef: { current: 'old.md' }, suppressChangeRef: suppressed, swapSeqRef: sequence, tabsRef: { current: [{ entry: { path: 'old.md' }, content: 'old content' }] }, token })
  applyBlocksToEditor({ editor: editor as never, blocks: [{ id: 'new', type: 'paragraph' }], editorContentPathRef: path, scrollTop: 80, suppressChangeRef: suppressed, targetPath: 'old.md', shouldAbort })
  if (reason === 'unmount') view.unmount()
  else createSwapToken(sequence, 'next.md', 'next content')
  suppressed.current = true
  frame(0)
  expect(path.current).toBeNull()
  expect(suppressed.current).toBe(true)
  expect(a.container.scrollTop).toBe(0)
  if (reason !== 'unmount') view.unmount()
})
