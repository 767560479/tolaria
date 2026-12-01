import { expect, it, vi } from 'vitest'
import { handleRemoteRichEditorPaste } from './richEditorPaste'

vi.mock('@tauri-apps/api/core', () => ({ convertFileSrc: (path: string) => path }))

it('imports only original pasted image IDs, never later images with the same URL', async () => {
  const url = 'https://example.com/a.png'
  const editor = { document: [{ id: 'old', type: 'image', props: { url } }], pasteText: vi.fn(), updateBlock: vi.fn() }
  let finish!: (result: { failedCount: number; totalCount: number; replacements: Map<string, string> }) => void
  handleRemoteRichEditorPaste({ editor, event: { clipboardData: { types: ['text/html'], getData: (type: string) => type === 'text/html' ? `<img src="${url}">` : '' } } as unknown as ClipboardEvent, defaultPasteHandler: () => { editor.document.push({ id: 'pasted', type: 'image', props: { url } }); return true } }, {
    vaultPath: '/vault', importImages: () => new Promise(resolve => { finish = resolve }),
  })
  editor.document.push({ id: 'later', type: 'image', props: { url } })
  finish({ failedCount: 0, totalCount: 1, replacements: new Map([[url, 'attachments/a.png']]) })
  await Promise.resolve()
  await Promise.resolve()
  expect(editor.updateBlock.mock.calls.map(call => call[0])).toEqual(['pasted'])
})
it('retains failed URLs, catches rejection, and retries only unchanged pasted images', async () => {
  const url = 'https://example.com/a.png'
  const editor = { document: [] as Array<{ id: string; type: string; props: { url: string } }>, pasteText: vi.fn(), updateBlock: vi.fn() }
  let retry: (() => Promise<void>) | null = null
  const importImages = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ failedCount: 0, totalCount: 1, replacements: new Map([[url, 'attachments/a.png']]) })
  handleRemoteRichEditorPaste({ editor, event: { clipboardData: { types: ['text/html'], getData: (type: string) => type === 'text/html' ? `<img src="${url}">` : '' } } as unknown as ClipboardEvent, defaultPasteHandler: () => { editor.document.push({ id: 'pasted', type: 'image', props: { url } }); return true } }, {
    vaultPath: '/vault', importImages, onRetryAvailable: value => { retry = value },
  })
  await Promise.resolve()
  await Promise.resolve()
  expect(editor.document[0].props.url).toBe(url)
  expect(retry).toBeTypeOf('function')
  editor.document.push({ id: 'later', type: 'image', props: { url } })
  await (retry as unknown as () => Promise<void>)()
  expect(editor.updateBlock.mock.calls.map(call => call[0])).toEqual(['pasted'])
})
