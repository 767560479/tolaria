import { invoke } from '@tauri-apps/api/core'
import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { persistContent, useSaveNote } from './useSaveNote'
import { clearNoteContentCache, getCachedNoteContentEntry } from './noteContentCache'

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('../mock-tauri', () => ({ isTauri: () => true }))

describe('native note persistence', () => {
  beforeEach(() => {
    vi.mocked(invoke).mockReset().mockResolvedValue(undefined)
    clearNoteContentCache()
  })

  it('sends image-heavy notes as UTF-8 bytes with a Unicode-safe path header', async () => {
    const content = `# Photo\n![photo](data:image/png;base64,${'A'.repeat(8 * 1024 * 1024)})\n中文 🖼`
    await persistContent('D:\\笔记\\日本語 🖼.md', content)

    const [command, body, options] = vi.mocked(invoke).mock.calls[0]
    expect(command).toBe('save_note_content_bytes')
    expect(ArrayBuffer.isView(body)).toBe(true)
    expect(new TextDecoder().decode(body as Uint8Array)).toBe(content)
    expect(options?.headers).toEqual({
      'x-tolaria-note-path': 'RDpc56yU6K6wXOaXpeacrOiqniDwn5a8Lm1k',
    })
  })

  it('keeps JSON through the small-note threshold and switches above it', async () => {
    const content = '中'.repeat(256 * 1024)
    await persistContent('/vault/note.md', content)
    expect(invoke).toHaveBeenLastCalledWith('save_note_content', {
      path: '/vault/note.md', content,
    })
    await persistContent('/vault/note.md', `${content}x`)
    expect(vi.mocked(invoke).mock.calls[1][0]).toBe('save_note_content_bytes')
  })

  it('propagates byte save failures without retrying JSON or updating state/cache', async () => {
    vi.mocked(invoke).mockRejectedValueOnce(new Error('Disk full'))
    const updateContent = vi.fn()
    const { result } = renderHook(() => useSaveNote(updateContent))

    await expect(result.current.saveNote('/vault/note.md', 'x'.repeat(256 * 1024 + 1)))
      .rejects.toThrow('Disk full')
    expect(invoke).toHaveBeenCalledTimes(1)
    expect(vi.mocked(invoke).mock.calls[0][0]).toBe('save_note_content_bytes')
    expect(updateContent).not.toHaveBeenCalled()
    expect(getCachedNoteContentEntry('/vault/note.md')).toBeNull()
  })
})
