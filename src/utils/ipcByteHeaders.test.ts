import { afterEach, describe, expect, it, vi } from 'vitest'
import { encodeIpcHeaders } from './ipcByteHeaders'
import { installFixtureVaultDesktopBridgeInBrowser } from '../../tests/helpers/fixtureVaultDesktopBridge'

afterEach(() => {
  Reflect.deleteProperty(window, '__TAURI__')
  Reflect.deleteProperty(window, '__TAURI_INTERNALS__')
  Reflect.deleteProperty(window, '__laputaTest')
  Reflect.deleteProperty(window, '__mockHandlers')
})

describe('IPC byte headers', () => {
  it('encodes UTF-8 metadata into ASCII headers', () => {
    expect(encodeIpcHeaders({
      'x-tolaria-vault-path': '/vault/日本',
      'x-tolaria-image-filename': '写真 🖼.png',
    })).toEqual({
      'x-tolaria-vault-path': 'L3ZhdWx0L+aXpeacrA==',
      'x-tolaria-image-filename': '5YaZ55yfIPCflrwucG5n',
    })
  })

  function fixtureInvoke() {
    Reflect.set(window, '__laputaTest', { dispatchBrowserMenuCommand: vi.fn() })
    installFixtureVaultDesktopBridgeInBrowser()
    return Reflect.get(Reflect.get(window, '__TAURI_INTERNALS__'), 'invoke') as (
      command: string, body: Uint8Array, options: { headers: Record<string, string> },
    ) => unknown
  }

  it('decodes byte note saves for the browser fixture without losing Unicode content', () => {
    const save = vi.fn()
    Reflect.set(window, '__mockHandlers', { save_note_content: save })
    const invoke = fixtureInvoke()
    invoke('save_note_content_bytes', new TextEncoder().encode('# 中文 🖼\r\n'), {
      headers: { 'x-tolaria-note-path': 'RDpc56yU6K6wXOaXpeacrOiqniDwn5a8Lm1k' },
    })
    expect(save).toHaveBeenCalledWith({ path: 'D:\\笔记\\日本語 🖼.md', content: '# 中文 🖼\r\n' })
  })

  it('decodes image bytes and metadata for existing fixture handlers', () => {
    const save = vi.fn()
    Reflect.set(window, '__mockHandlers', { save_image: save })
    const invoke = fixtureInvoke()
    invoke('save_image_bytes', new Uint8Array([0x89, 0x50, 0, 0xff]), {
      headers: {
        'x-tolaria-vault-path': 'L3ZhdWx0L+aXpeacrA==',
        'x-tolaria-image-filename': '5YaZ55yfIPCflrwucG5n',
      },
    })
    expect(save).toHaveBeenCalledWith({
      vaultPath: '/vault/日本', filename: '写真 🖼.png', data: 'iVAA/w==',
    })
  })

  it('preserves a UTF-8 BOM in byte note saves just as the native decoder does', () => {
    const save = vi.fn()
    Reflect.set(window, '__mockHandlers', { save_note_content: save })
    const invoke = fixtureInvoke()
    invoke('save_note_content_bytes', new TextEncoder().encode('\uFEFF# Note\r\n'), {
      headers: { 'x-tolaria-note-path': 'L3ZhdWx0L25vdGUubWQ=' },
    })
    expect(save).toHaveBeenCalledWith({ path: '/vault/note.md', content: '\uFEFF# Note\r\n' })
  })

  it('rejects missing headers, invalid UTF-8 and unknown byte commands before writing fixtures', () => {
    const save = vi.fn()
    Reflect.set(window, '__mockHandlers', { save_note_content: save, save_image: save })
    const invoke = fixtureInvoke()
    expect(() => invoke('save_note_content_bytes', new Uint8Array([0x61]), { headers: {} })).toThrow()
    expect(() => invoke('save_note_content_bytes', new Uint8Array([0xff]), {
      headers: { 'x-tolaria-note-path': 'L3ZhdWx0L25vdGUubWQ=' },
    })).toThrow()
    expect(() => invoke('unknown', new Uint8Array(), { headers: {} })).toThrow()
    expect(save).not.toHaveBeenCalled()
  })
})
