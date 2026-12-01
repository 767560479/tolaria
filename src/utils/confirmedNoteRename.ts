import { notePathsMatch } from './notePathIdentity'
export const CONFIRMED_NOTE_RENAME_EVENT = 'laputa:confirmed-note-rename'
export interface ConfirmedNoteRename { oldPath: string; newPath: string; oldVault: string; newVault: string }
export function dispatchConfirmedNoteRename(detail: ConfirmedNoteRename): void {
  window.dispatchEvent(new CustomEvent<ConfirmedNoteRename>(CONFIRMED_NOTE_RENAME_EVENT, { detail }))
}
export function renameBelongsToVaults(detail: ConfirmedNoteRename, roots: readonly string[]): boolean {
  return roots.some(root => notePathsMatch(root, detail.oldVault)) && roots.some(root => notePathsMatch(root, detail.newVault))
}
