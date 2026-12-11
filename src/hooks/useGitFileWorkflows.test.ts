import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { makeEntry } from '../test-utils/noteListTestUtils'
import type { VaultEntry } from '../types'
import { useGitFileWorkflows } from './useGitFileWorkflows'

const COMMIT_HASH = 'abc1234def5678'

function renderWorkflows(historyRepositoryPath: string, entries: VaultEntry[]) {
  const onSelectNote = vi.fn()
  const onOpenTabWithContent = vi.fn()
  const { result } = renderHook(() => useGitFileWorkflows({
    activeTabPath: null,
    allGitModifiedFiles: [],
    changesRepositoryPath: historyRepositoryPath,
    effectiveSelection: { kind: 'filter', filter: 'all' },
    entriesByPath: new Map(entries.map((entry) => [entry.path, entry])),
    historyRepositoryPath,
    loadModifiedFilesForRepository: vi.fn(),
    onCloseAllTabs: vi.fn(),
    onOpenTabWithContent,
    onReplaceActiveTab: vi.fn(),
    onSelectNote,
    reloadVault: vi.fn(async () => entries),
    resolvedPath: historyRepositoryPath,
    selectedChangesModifiedFiles: [],
    setToastMessage: vi.fn(),
    tabs: [],
    vaultEntries: entries,
    visibleEntries: entries,
  }))
  return { result, onSelectNote, onOpenTabWithContent }
}

describe('history note path identity', () => {
  it.each([
    [String.raw`C:\Users\alex\Vault`, String.raw`C:\Users\alex\Vault\daily.md`, 'daily.md'],
    [String.raw`C:\Users\alex\Vault`, String.raw`C:\Users\alex\Vault\projects\plan.md`, 'projects/plan.md'],
    [String.raw`\\?\C:\Users\alex\Vault`, String.raw`C:\Users\alex\Vault\projects\plan.md`, 'projects/plan.md'],
    ['C:\\Users\\alex\\Vault\\', String.raw`C:\Users\alex\Vault\daily.md`, 'daily.md'],
    ['/Users/alex/Vault', '/Users/alex/Vault/projects/plan.md', 'projects/plan.md'],
  ])('opens a commit diff for %s and %s', (vaultPath, path, gitPath) => {
    const entry = makeEntry({ path })
    const other = makeEntry({ path: '/another-vault/projects/plan.md' })
    const { result, onSelectNote, onOpenTabWithContent } = renderWorkflows(vaultPath, [other, entry])
    act(() => { result.current.handlePulseOpenNote(gitPath, COMMIT_HASH) })
    expect(onSelectNote).toHaveBeenCalledWith(entry)
    expect(onOpenTabWithContent).not.toHaveBeenCalled()
    expect(result.current.pendingDiffRequest).toMatchObject({ path, commitHash: COMMIT_HASH })
  })

  it('opens an existing Windows note without requesting a commit diff', () => {
    const entry = makeEntry({ path: String.raw`C:\Vault\notes\中文.md` })
    const { result, onSelectNote, onOpenTabWithContent } = renderWorkflows(String.raw`C:\Vault`, [entry])
    act(() => { result.current.handlePulseOpenNote('notes/中文.md') })
    expect(onSelectNote).toHaveBeenCalledWith(entry)
    expect(onOpenTabWithContent).not.toHaveBeenCalled()
    expect(result.current.pendingDiffRequest).toBeNull()
  })

  it('preserves deleted-note previews and queues their commit diff', () => {
    const { result, onSelectNote, onOpenTabWithContent } = renderWorkflows('C:\\Vault\\', [])
    act(() => { result.current.handlePulseOpenNote('archive/gone.md', COMMIT_HASH) })
    expect(onSelectNote).not.toHaveBeenCalled()
    expect(onOpenTabWithContent).toHaveBeenCalledWith(expect.objectContaining({
      path: 'C:\\Vault/archive/gone.md',
      filename: 'gone.md',
      __deletedNotePreview: true,
      __deletedRelativePath: 'archive/gone.md',
    }), 'Content not available')
    expect(result.current.pendingDiffRequest).toMatchObject({
      path: 'C:\\Vault/archive/gone.md', commitHash: COMMIT_HASH,
    })
  })
})
