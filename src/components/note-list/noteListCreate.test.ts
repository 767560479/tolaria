import { describe, expect, it, vi } from 'vitest'
import type { SidebarSelection } from '../../types'
import { createNoteCommandHandler } from './noteListCreate'

describe('createNoteCommandHandler', () => {
  it('creates a Cmd+N note in the selected folder', () => {
    const onCreateNote = vi.fn()
    const selection: SidebarSelection = { kind: 'folder', path: 'Projects/2026', rootPath: '/vault' }

    createNoteCommandHandler(onCreateNote, selection)()

    expect(onCreateNote).toHaveBeenCalledWith(undefined, {
      creationPath: 'cmd_n',
      folderPath: 'Projects/2026',
      vaultPath: '/vault',
    })
  })

  it('creates a Cmd+N note in the selected type section', () => {
    const onCreateNote = vi.fn()
    const selection: SidebarSelection = { kind: 'sectionGroup', type: 'Project' }

    createNoteCommandHandler(onCreateNote, selection)()

    expect(onCreateNote).toHaveBeenCalledWith('Project')
  })

  it('preserves explicit type and options from other create commands', () => {
    const onCreateNote = vi.fn()
    const selection: SidebarSelection = { kind: 'folder', path: 'Projects', rootPath: '/vault' }
    const options = { creationPath: 'cmd_sheet' as const, format: 'csv' as const }

    createNoteCommandHandler(onCreateNote, selection)('Sheet', options)

    expect(onCreateNote).toHaveBeenCalledWith('Sheet', options)
  })
})
