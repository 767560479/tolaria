import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { EditorRecoveryPanel } from './EditorRecoveryPanel'
import type { RecoverySnapshot, RecoveryRecordResult } from '../lib/editorRecoveryStore'
import { useState } from 'react'
import { Button } from './ui/button'
vi.mock('../hooks/useNoteCreation', () => ({ persistNewNote: vi.fn(async () => {}) }))
vi.mock('../lib/telemetry', () => ({ trackEvent: vi.fn() }))
vi.mock('../lib/editorRecoveryRuntime', () => ({
  editorRecoveryStore: { list: async () => [{ id: 'old', vault: '/v', path: '/v/a.md', content: 'recovered', savedAt: 1, persisted: false }], record: vi.fn(async (snapshot: RecoverySnapshot): Promise<RecoveryRecordResult> => ({ stored: true, snapshot })), discard: vi.fn() },
  subscribeEditorRecovery: () => () => {}, editorRecoveryStatus: () => ({ saveFailed: false, storageFailed: false }),
}))
it('supports a toolbar-owned dialog without a duplicate history trigger', async () => {
  function ToolbarHistory() {
    const [open, setOpen] = useState(false)
    return <>
      <Button onClick={() => setOpen(true)}>Toolbar history</Button>
      <EditorRecoveryPanel vault="/v" path="/v/a.md" content="current" onRestore={vi.fn()} onRetry={vi.fn()} open={open} onOpenChange={setOpen} showTrigger={false} />
    </>
  }
  render(<ToolbarHistory />)
  expect(screen.queryByRole('button', { name: 'Local history' })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Toolbar history' }))
  expect(await screen.findByRole('dialog', { name: 'Local history' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Close' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
})
it('previews without changing the note and rejects restore over an intervening edit', async () => {
  const onRestore = vi.fn()
  const props = { vault: '/v', path: '/v/a.md', content: 'current', onRestore, onRetry: vi.fn() }
  const { rerender } = render(<EditorRecoveryPanel {...props} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Local history' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Preview' }))
  expect(onRestore).not.toHaveBeenCalled()
  rerender(<EditorRecoveryPanel {...props} content="new edit" />)
  fireEvent.click(screen.getByRole('button', { name: 'Restore' }))
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('changed'))
  expect(onRestore).not.toHaveBeenCalled()
})

it('records the displayed content before an explicit restore', async () => {
  const { editorRecoveryStore } = await import('../lib/editorRecoveryRuntime')
  const onRestore = vi.fn()
  render(<EditorRecoveryPanel vault="/v" path="/v/a.md" content="current" onRestore={onRestore} onRetry={vi.fn()} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Local history' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Preview' }))
  fireEvent.click(screen.getByRole('button', { name: 'Restore' }))
  await waitFor(() => expect(onRestore).toHaveBeenCalledWith('recovered'))
  expect(editorRecoveryStore.record).toHaveBeenCalledWith(expect.objectContaining({ content: 'current', persisted: false }))
  expect(vi.mocked(editorRecoveryStore.record).mock.invocationCallOrder.at(-1)).toBeLessThan(onRestore.mock.invocationCallOrder[0])
})

it('does not restore when preservation of the displayed content is rejected', async () => {
  const { editorRecoveryStore } = await import('../lib/editorRecoveryRuntime')
  vi.mocked(editorRecoveryStore.record).mockResolvedValueOnce({ stored: false, snapshot: null })
  const onRestore = vi.fn()
  render(<EditorRecoveryPanel vault="/v" path="/v/a.md" content="large current note" onRestore={onRestore} onRetry={vi.fn()} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Local history' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Preview' }))
  fireEvent.click(screen.getByRole('button', { name: 'Restore' }))
  await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())
  expect(onRestore).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'Copy unsaved Markdown' })).toBeEnabled()
  expect(screen.getByRole('button', { name: 'Save a recovery copy' })).toBeEnabled()
})
