import { normalizeNotePathForIdentity } from '../utils/notePathIdentity'

export interface RecoverySnapshot {
  id: string
  vault: string
  path: string
  content: string
  savedAt: number
  persisted: boolean
}

export interface RecoveryStorage {
  update: (transform: (items: RecoverySnapshot[]) => RecoverySnapshot[]) => Promise<RecoverySnapshot[]>
}

export interface RecoveryRecordResult {
  stored: boolean
  snapshot: RecoverySnapshot | null
}

interface RecoveryStoreOptions {
  maxBytes?: number
}

function identity(item: Pick<RecoverySnapshot, 'vault' | 'path'>): string {
  return JSON.stringify([normalizeNotePathForIdentity(item.vault), normalizeNotePathForIdentity(item.path)])
}

export function pruneRecoverySnapshots(items: RecoverySnapshot[], maxBytes = 32 * 1024 * 1024): RecoverySnapshot[] {
  const newest = [...items].sort((a, b) => b.savedAt - a.savedAt)
  const heads = new Set<string>()
  const priorities = new Map<RecoverySnapshot, number>()
  for (const item of newest) {
    const key = JSON.stringify([identity(item), item.persisted])
    if (heads.has(key)) continue
    heads.add(key)
    priorities.set(item, item.persisted ? 1 : 0)
  }
  const sorted = newest.sort((a, b) => (priorities.get(a) ?? 2) - (priorities.get(b) ?? 2) || b.savedAt - a.savedAt)
  const counts = new Map<string, number>()
  let bytes = 0
  return sorted.filter(item => {
    const key = identity(item)
    const count = counts.get(key) ?? 0
    const size = new Blob([JSON.stringify(item)]).size
    if (count >= 30 || bytes + size > maxBytes) return false
    counts.set(key, count + 1)
    bytes += size
    return true
  })
}

export function recordRecoverySnapshot(items: RecoverySnapshot[], snapshot: RecoverySnapshot, maxBytes?: number): RecoverySnapshot[] {
  const duplicate = items.find(item => identity(item) === identity(snapshot) && item.content === snapshot.content)
  const next = duplicate
    ? items.map(item => item === duplicate && snapshot.persisted ? { ...item, persisted: true } : item)
    : [...items, snapshot]
  return pruneRecoverySnapshots(next, maxBytes)
}

export function createIndexedDbRecoveryStorage(): RecoveryStorage {
  return {
    update: transform => new Promise((resolve, reject) => {
      let blocked = false
      const request = indexedDB.open('tolaria-editor-recovery', 1)
      request.onupgradeneeded = () => request.result.createObjectStore('snapshots', { keyPath: 'id' })
      request.onerror = () => reject(request.error)
      request.onblocked = () => { blocked = true; reject(new Error('Recovery storage is blocked')) }
      request.onsuccess = () => {
        const db = request.result
        if (blocked) { db.close(); return }
        db.onversionchange = () => db.close()
        const tx = db.transaction('snapshots', 'readwrite')
        const store = tx.objectStore('snapshots')
        const read = store.getAll()
        let result: RecoverySnapshot[] = []
        read.onsuccess = () => {
          try {
            const previous = read.result as RecoverySnapshot[]
            result = transform(previous)
            if (result === previous) return
            store.clear()
            for (const item of result) store.put(item)
          } catch (error) {
            tx.abort()
            reject(error)
          }
        }
        tx.oncomplete = () => { db.close(); resolve(result) }
        tx.onerror = () => { db.close(); reject(tx.error) }
        tx.onabort = () => { db.close(); reject(tx.error ?? new Error('Recovery transaction aborted')) }
      }
    }),
  }
}

export function createRecoveryStore(storage: RecoveryStorage = createIndexedDbRecoveryStorage(), options: RecoveryStoreOptions = {}) {
  return {
    record: async (snapshot: RecoverySnapshot): Promise<RecoveryRecordResult> => {
      const items = await storage.update(items => recordRecoverySnapshot(items, snapshot, options.maxBytes))
      const retained = items.find(item => identity(item) === identity(snapshot) && item.content === snapshot.content)
      return { stored: retained !== undefined, snapshot: retained ?? null }
    },
    list: async (vault: string, path: string) => {
      const items = await storage.update(items => items)
      return items.filter(item => identity(item) === identity({ vault, path })).sort((a, b) => b.savedAt - a.savedAt)
    },
    acknowledge: (vault: string, path: string, content: string) => storage.update(items => items.map(item =>
      identity(item) === identity({ vault, path }) && item.content === content ? { ...item, persisted: true } : item)),
    discard: (id: string) => storage.update(items => items.filter(item => item.id !== id || item.persisted)),
    rename: (vault: string, path: string, nextPath: string, nextVault = vault) => storage.update(items => pruneRecoverySnapshots(items.map(item =>
      identity(item) === identity({ vault, path }) ? { ...item, path: nextPath, vault: nextVault } : item), options.maxBytes)),
  }
}
