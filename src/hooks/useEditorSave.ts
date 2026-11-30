import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { SetStateAction } from 'react'
import { useSaveNote } from './useSaveNote'
import { createTranslator, type AppLocale } from '../lib/i18n'
import { canWritePathToVault } from '../utils/vaultPathContainment'
import { notePathsMatch } from '../utils/notePathIdentity'
import { createEditorSaveQueue, type QueuedEditorSave } from '../lib/editorSaveQueue'
import { recordEditorRecovery, setEditorSaveFailure, renameEditorRecovery } from '../lib/editorRecoveryRuntime'
interface Tab {
  entry: { path: string }
  content: string
}

interface EditorSaveConfig {
  updateVaultContent: (path: string, content: string) => void
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Tab types vary between layers
  setTabs: (fn: SetStateAction<any[]>) => void
  setToastMessage: (msg: string | null) => void
  onAfterSave?: () => void
  /** Called immediately before content is persisted to disk. */
  onBeforePersist?: (path: string) => void
  /** Called after content is persisted — used to clear unsaved state and live-reload themes. */
  onNotePersisted?: (path: string, content: string) => void
  /** Resolve stale paths (for example after a note rename) before persisting buffered content. */
  resolvePath?: (path: string) => string
  /** Wait for an in-flight path change to settle before persisting buffered content. */
  resolvePathBeforeSave?: (path: string) => Promise<string>
  /** False when editor state is present but no vault is available to receive writes. */
  canPersist?: boolean
  /** Clears pending debounced content when the persistence target changes. */
  persistenceScope?: string | readonly string[]
  disabledSaveMessage?: string
  locale?: AppLocale
}

const noop = () => {}
export const AUTO_SAVE_DEBOUNCE_MS = 1_500
export const MISSING_ACTIVE_VAULT_SAVE_MESSAGE = 'Select or restore a vault before saving.'
type Translator = ReturnType<typeof createTranslator>
function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}

function isInvalidPathSaveError(message: string): boolean {
  const normalized = message.toLowerCase()
  return normalized.includes('os error 123')
    || normalized.includes('filename, directory name, or volume label syntax is incorrect')
    || normalized.includes('path is invalid on this platform')
}

function formatSaveFailureMessage(error: unknown, t: Translator): string {
  const message = errorMessage(error)
  if (isInvalidPathSaveError(message)) return t('save.error.invalidPath')
  return t('save.error.failed', { error: message })
}

function applyTabContent(
  setTabs: EditorSaveConfig['setTabs'],
  path: string,
  content: string,
): void {
  setTabs((prev: Tab[]) => {
    let changed = false
    const next = prev.map((t) => {
      if (!notePathsMatch(t.entry.path, path)) return t
      if (t.content === content) return t
      changed = true
      return { ...t, content }
    })
    return changed ? next : prev
  })
}

export function useEditorSave(config: EditorSaveConfig) {
  const { setTabs, updateVaultContent } = config
  const latest = useRef(config)
  useLayoutEffect(() => { latest.current = config }, [config])
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const [saveFailures, setSaveFailures] = useState<ReturnType<ReturnType<typeof createEditorSaveQueue>['failures']>>([])
  const t = useMemo(() => createTranslator(config.locale ?? 'en'), [config.locale])
  const queueRef = useRef<ReturnType<typeof createEditorSaveQueue> | null>(null)
  const updateContent = useCallback((path: string, content: string) => {
    const scope = latest.current.persistenceScope ?? ''
    if (!canWritePathToVault(path, scope)) return
    const pending = queueRef.current?.pending().find(item => notePathsMatch(item.path, path))
    if (pending && pending.content !== content) return
    updateVaultContent(path, content)
    applyTabContent(setTabs, path, content)
  }, [setTabs, updateVaultContent])
  const { saveNote } = useSaveNote(updateContent)
  const saveRef = useRef(saveNote)
  useLayoutEffect(() => { saveRef.current = saveNote }, [saveNote])
  if (!queueRef.current) queueRef.current = createEditorSaveQueue(async item => {
    const captured = latest.current
    const path = captured.resolvePath?.(item.path) ?? item.path
    const target = await (captured.resolvePathBeforeSave?.(path) ?? Promise.resolve(path))
    if (!canWritePathToVault(target, item.vault)) throw new Error('Save target is outside its owning vault')
    if (!canWritePathToVault(target, latest.current.persistenceScope ?? '')) throw new Error('Save scope is no longer mounted')
    captured.onBeforePersist?.(target)
    void recordEditorRecovery(item)
    try { await saveRef.current(target, item.content) } catch (error) {
      setEditorSaveFailure(item, error)
      throw error
    }
    if (target !== item.path) {
      void renameEditorRecovery(item.vault, item.path, target)
    }
    void recordEditorRecovery({ ...item, path: target }, true)
    const pending = queueRef.current?.pending().find(candidate => notePathsMatch(candidate.path, item.path))
    if (!pending || pending === item) setEditorSaveFailure(item)
    if (canWritePathToVault(target, latest.current.persistenceScope ?? '')) captured.onNotePersisted?.(target, item.content)
  })
  const queue = queueRef.current
  const cancelTimers = useCallback(() => {
    for (const timer of timers.current.values()) clearTimeout(timer)
    timers.current.clear()
  }, [])
  useEffect(() => cancelTimers, [cancelTimers])
  const owningVault = useCallback((path: string): string | undefined => {
    const scope = latest.current.persistenceScope ?? ''
    if (typeof scope === 'string') return canWritePathToVault(path, scope) ? scope : undefined
    return [...scope].sort((a, b) => b.length - a.length).find(vault => canWritePathToVault(path, vault))
  }, [])
  const flush = useCallback(async (path?: string) => {
    if (latest.current.canPersist === false) return false
    const vault = path ? owningVault(path) : undefined
    if (path && vault === undefined) return false
    try {
      const pending = path ? queue.pending().find(item => notePathsMatch(latest.current.resolvePath?.(item.path) ?? item.path, path)) : undefined
      return await queue.flush(path ? { vault: vault ?? '', path: pending?.path ?? path } : undefined)
    }
    finally { setSaveFailures(queue.failures()) }
  }, [owningVault, queue])
  const handleContentChange = useCallback((path: string, content: string) => {
    const currentPath = latest.current.resolvePath?.(path) ?? path
    const vault = owningVault(currentPath)
    if (vault === undefined) return
    const item: QueuedEditorSave = { vault, path: currentPath, content }
    queue.set(item)
    void recordEditorRecovery(item)
    applyTabContent(latest.current.setTabs, currentPath, content)
    const previous = timers.current.get(currentPath)
    if (previous) clearTimeout(previous)
    if (latest.current.canPersist === false) return
    timers.current.set(currentPath, setTimeout(() => {
      timers.current.delete(currentPath)
      void flush(currentPath).then(saved => {
        if (saved) latest.current.onAfterSave?.()
      }).catch(error => latest.current.setToastMessage(formatSaveFailureMessage(error, t)))
    }, AUTO_SAVE_DEBOUNCE_MS))
  }, [flush, owningVault, queue, t])
  const handleSave = useCallback(async (fallback?: { path: string; content: string }) => {
    cancelTimers()
    if (latest.current.canPersist === false) {
      const unsaved = queue.pending().length > 0 || fallback !== undefined
      latest.current.setToastMessage(unsaved ? latest.current.disabledSaveMessage ?? t('save.toast.missingActiveVault') : t('save.toast.nothingToSave'))
      return !unsaved
    }
    if (fallback && !queue.pending().some(item => notePathsMatch(item.path, fallback.path))) {
      const vault = owningVault(fallback.path)
      if (vault !== undefined) queue.set({ ...fallback, vault })
    }
    try {
      const saved = await flush()
      latest.current.setToastMessage(t(saved ? 'save.toast.saved' : 'save.toast.nothingToSave'))
      ;(latest.current.onAfterSave ?? noop)()
      return true
    } catch (error) {
      latest.current.setToastMessage(formatSaveFailureMessage(error, t))
      return false
    }
  }, [cancelTimers, flush, owningVault, queue, t])
  const savePending = useCallback(() => { cancelTimers(); return flush() }, [cancelTimers, flush])
  const savePendingForPath = useCallback((path: string) => {
    const timer = timers.current.get(path)
    if (timer) clearTimeout(timer)
    timers.current.delete(path)
    return flush(path)
  }, [flush])
  return { handleSave, handleContentChange, savePendingForPath, savePending, saveFailures }
}
