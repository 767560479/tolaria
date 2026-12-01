import { act, renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useEditorSave } from './useEditorSave'
vi.mock('./useSaveNote', () => ({ useSaveNote: () => ({ saveNote: vi.fn(async () => {}) }) }))
it('retains buffered revisions for more than one note', async () => {
  const persisted = vi.fn()
  const { result } = renderHook(() => useEditorSave({ updateVaultContent: vi.fn(), setTabs: vi.fn(), setToastMessage: vi.fn(), onNotePersisted: persisted, persistenceScope: '/v' }))
  act(() => {
    result.current.handleContentChange('/v/a.md', 'a')
    result.current.handleContentChange('/v/b.md', 'b')
  })
  await act(async () => { await result.current.savePending() })
  expect(persisted).toHaveBeenCalledWith('/v/a.md', 'a')
  expect(persisted).toHaveBeenCalledWith('/v/b.md', 'b')
})
