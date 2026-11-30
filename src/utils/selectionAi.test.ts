import { describe, expect, it, vi } from 'vitest'
import { requestSelectionAi } from './selectionAi'
import type { Settings } from '../types'

describe('selection AI boundary', () => {
  it('rejects an empty source before even loading settings', async () => {
    const stream = vi.fn(); const loadSettings = vi.fn()
    await expect(requestSelectionAi({ action: 'rewrite', text: ' \n\t', signal: new AbortController().signal, onText: vi.fn(), onError: vi.fn(), onDone: vi.fn() }, { loadSettings, stream })).rejects.toThrow('selection')
    expect(loadSettings).not.toHaveBeenCalled(); expect(stream).not.toHaveBeenCalled()
  })
  it('does not dispatch with disabled AI', async () => {
    const stream = vi.fn()
    await expect(requestSelectionAi({ action: 'rewrite', text: 'selected', signal: new AbortController().signal, onText: vi.fn(), onError: vi.fn(), onDone: vi.fn() }, { loadSettings: async () => ({ ai_features_enabled: false } as Settings), stream })).rejects.toThrow('unavailable')
    expect(stream).not.toHaveBeenCalled()
  })
  it('passes only selected text and configured target without vault tools', async () => {
    const stream = vi.fn()
    const settings = { ai_model_providers: [{ id: 'local', name: 'Local', kind: 'ollama', models: [{ id: 'model', capabilities: {} }] }] } as Settings
    await requestSelectionAi({ action: 'shorten', text: 'only this', signal: new AbortController().signal, onText: vi.fn(), onError: vi.fn(), onDone: vi.fn() }, { loadSettings: async () => settings, stream })
    expect(stream.mock.calls[0][0]).toMatchObject({ message: 'only this', model: { id: 'model' } })
    expect(stream.mock.calls[0][0]).not.toHaveProperty('vaultPath')
    expect(stream.mock.calls[0][0]).not.toHaveProperty('vaultPaths')
  })
})
  it('keeps Error followed by Done terminal and ignores late text', async () => {
    const onText = vi.fn(); const onError = vi.fn(); const onDone = vi.fn()
    const settings = { ai_model_providers: [{ id: 'local', name: 'Local', kind: 'ollama', models: [{ id: 'model', capabilities: {} }] }] } as Settings
    const stream = vi.fn(async (request: Parameters<typeof import('./streamAiModel').streamAiModel>[0]) => { request.callbacks.onError('failed'); request.callbacks.onDone(); request.callbacks.onText('late') })
    await requestSelectionAi({ action: 'rewrite', text: 'text', signal: new AbortController().signal, onText, onError, onDone }, { loadSettings: async () => settings, stream })
    expect(onError).toHaveBeenCalledOnce(); expect(onDone).not.toHaveBeenCalled(); expect(onText).not.toHaveBeenCalled()
  })
