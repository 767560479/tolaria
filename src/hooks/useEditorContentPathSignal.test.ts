import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useEditorContentPathSignal } from './useEditorContentPathSignal'

function swapped(path: string): void {
  act(() => { window.dispatchEvent(new CustomEvent('laputa:editor-tab-swapped', { detail: { path } })) })
}

describe('editor content path ownership', () => {
  it('keeps both pane readiness signals after each pane publishes its own note', () => {
    const left = renderHook(() => useEditorContentPathSignal('/vault/a.md'))
    const right = renderHook(() => useEditorContentPathSignal('/vault/b.md'))
    swapped('/vault/a.md')
    expect(left.result.current.path).toBe('/vault/a.md')
    expect(right.result.current.path).toBeNull()
    swapped('/vault/b.md')
    expect(left.result.current.path).toBe('/vault/a.md')
    expect(right.result.current.path).toBe('/vault/b.md')
  })

  it('ignores an old note publication after its pane changes notes', () => {
    const view = renderHook(({ path }) => useEditorContentPathSignal(path), { initialProps: { path: '/vault/a.md' } })
    swapped('/vault/a.md')
    view.rerender({ path: '/vault/b.md' })
    swapped('/vault/b.md')
    swapped('/vault/a.md')
    expect(view.result.current).toEqual({ path: '/vault/b.md', version: 2 })
  })

  it('matches equivalent native and normalized note paths', () => {
    const view = renderHook(() => useEditorContentPathSignal('D:\\vault\\note.md'))
    swapped('D:/vault/note.md')
    expect(view.result.current).toEqual({ path: 'D:/vault/note.md', version: 1 })
  })
})
