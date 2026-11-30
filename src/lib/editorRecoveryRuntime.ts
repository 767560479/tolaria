import { createRecoveryStore, type RecoverySnapshot } from './editorRecoveryStore'
import { editorSaveIdentity, type QueuedEditorSave } from './editorSaveQueue'

export const editorRecoveryStore = createRecoveryStore()
const listeners = new Set<() => void>()
const errors = new Map<string, unknown>()
let storageFailed = false
export const subscribeEditorRecovery = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export function notifyEditorRecovery(): void { for (const listener of listeners) listener() }
export function setEditorSaveFailure(item: QueuedEditorSave, error?: unknown): void {
  const key = editorSaveIdentity(item)
  if (error === undefined) errors.delete(key)
  else errors.set(key, error)
  notifyEditorRecovery()
}
export function editorRecoveryStatus(vault: string, path: string) {
  return { saveFailed: errors.has(editorSaveIdentity({ vault, path })), storageFailed }
}
export async function recordEditorRecovery(item: QueuedEditorSave, persisted = false): Promise<void> {
  try {
    const snapshot: RecoverySnapshot = { ...item, persisted, id: crypto.randomUUID(), savedAt: Date.now() }
    const result = await editorRecoveryStore.record(snapshot)
    storageFailed = !result.stored
  } catch { storageFailed = true }
  notifyEditorRecovery()
}

export async function renameEditorRecovery(vault: string, path: string, nextPath: string, nextVault = vault): Promise<void> {
  try {
    await editorRecoveryStore.rename(vault, path, nextPath, nextVault)
    storageFailed = false
  } catch { storageFailed = true }
  notifyEditorRecovery()
}
