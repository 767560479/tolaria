import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useEditorSaveWithLinks } from './useEditorSaveWithLinks'
vi.mock('./useEditorSave', () => ({ useEditorSave: () => ({ handleContentChange: vi.fn() }) }))
afterEach(() => vi.useRealTimers())
it('updates equal outgoing links independently for different notes', async () => {
  vi.useFakeTimers()
  const updateEntry = vi.fn()
  const { result } = renderHook(() => useEditorSaveWithLinks({ updateEntry, setTabs: vi.fn(), setToastMessage: vi.fn(), onAfterSave: vi.fn(), persistenceScope: '/v' }))
  act(() => {
    result.current.handleContentChange('/v/a.md', '[[Target]]')
    result.current.handleContentChange('/v/b.md', '[[Target]]')
  })
  await act(async () => { await vi.advanceTimersByTimeAsync(1600) })
  expect(updateEntry).toHaveBeenCalledWith('/v/a.md', { outgoingLinks: ['Target'] })
  expect(updateEntry).toHaveBeenCalledWith('/v/b.md', { outgoingLinks: ['Target'] })
})
