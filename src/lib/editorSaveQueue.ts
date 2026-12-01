import { normalizeNotePathForIdentity } from '../utils/notePathIdentity'

export interface QueuedEditorSave {
  vault: string
  path: string
  content: string
}

export function editorSaveIdentity(item: Pick<QueuedEditorSave, 'vault' | 'path'>): string {
  return JSON.stringify([normalizeNotePathForIdentity(item.vault), normalizeNotePathForIdentity(item.path)])
}

/** A failed revision stays queued; completions only remove their own revision. */
export function createEditorSaveQueue(persist: (item: QueuedEditorSave) => Promise<void>) {
  const pending = new Map<string, QueuedEditorSave>()
  const inFlight = new Map<string, { item: QueuedEditorSave; promise: Promise<boolean> }>()
  const failures = new Map<string, { revision: QueuedEditorSave; error: unknown }>()
  const flushOne = async (item: QueuedEditorSave): Promise<boolean> => {
    const key = editorSaveIdentity(item)
    let previous = inFlight.get(key)
    while (previous) {
      if (previous.item === item) return previous.promise
      try { await previous.promise } catch {
        // A predecessor's failure must not cancel this newer requested revision.
      }
      if (pending.get(key) !== item) return false
      if (inFlight.get(key) === previous) inFlight.delete(key)
      previous = inFlight.get(key)
    }
    const operation = Promise.resolve().then(async () => {
      try {
        await persist(item)
        if (pending.get(key) === item) {
          pending.delete(key)
          failures.delete(key)
        }
        return true
      } catch (error) {
        if (pending.get(key) === item) failures.set(key, { revision: item, error })
        throw error
      }
    })
    inFlight.set(key, { item, promise: operation })
    try { return await operation } finally {
      if (inFlight.get(key)?.promise === operation) inFlight.delete(key)
    }
  }
  return {
    set: (item: QueuedEditorSave) => { pending.set(editorSaveIdentity(item), item) },
    pending: () => [...pending.values()],
    failures: () => [...failures.values()],
    flush: async (note?: Pick<QueuedEditorSave, 'vault' | 'path'>) => {
      const items = [...pending.values()].filter(item => !note || editorSaveIdentity(item) === editorSaveIdentity(note))
      const results = await Promise.all(items.map(flushOne))
      return results.some(Boolean)
    },
  }
}
