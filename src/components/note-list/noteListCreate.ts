import type { SidebarSelection } from '../../types'
import type { ImmediateCreateOptions } from '../../hooks/useNoteCreation'

type CreateNote = (type?: string, options?: ImmediateCreateOptions) => void

export function createNoteCommandHandler(onCreateNote: CreateNote, selection: SidebarSelection): CreateNote {
  return (type, options) => {
    if (type !== undefined || options !== undefined) {
      onCreateNote(type, options)
      return
    }

    if (selection.kind === 'sectionGroup') {
      onCreateNote(selection.type)
      return
    }

    if (selection.kind === 'folder') {
      onCreateNote(undefined, {
        creationPath: 'cmd_n',
        folderPath: selection.path,
        vaultPath: selection.rootPath,
      })
      return
    }

    onCreateNote(undefined, { creationPath: 'cmd_n' })
  }
}
