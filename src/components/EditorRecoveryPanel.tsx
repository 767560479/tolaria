import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog'
import { Textarea } from './ui/textarea'
import { createTranslator, type AppLocale } from '../lib/i18n'
import { editorRecoveryStore, editorRecoveryStatus, subscribeEditorRecovery } from '../lib/editorRecoveryRuntime'
import type { RecoverySnapshot } from '../lib/editorRecoveryStore'
import { writeClipboardText } from '../utils/clipboardText'
import { persistNewNote } from '../hooks/useNoteCreation'
import { joinVaultPath } from '../utils/notePathIdentity'
import { trackEvent } from '../lib/telemetry'

interface Props {
  vault: string
  path: string
  content: string
  getCurrentContent?: () => string
  locale?: AppLocale
  onRestore: (content: string) => void
  onRetry: () => void | Promise<unknown>
  open?: boolean
  onOpenChange?: (open: boolean) => void
  showTrigger?: boolean
}

export function EditorRecoveryPanel(props: Props) {
  const { vault, path, content, onRestore, onRetry, locale = 'en' } = props
  const t = useMemo(() => createTranslator(locale), [locale])
  const current = useRef(props)
  current.current = props
  const [snapshots, setSnapshots] = useState<RecoverySnapshot[]>([])
  const [internalOpen, setInternalOpen] = useState(false)
  const open = props.open ?? internalOpen
  const setOpen = (next: boolean) => {
    setInternalOpen(next)
    props.onOpenChange?.(next)
    if (!next) setPreview(null)
  }
  const [preview, setPreview] = useState<{ snapshot: RecoverySnapshot; original: string } | null>(null)
  const [status, setStatus] = useState(() => editorRecoveryStatus(vault, path))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [preservationFailed, setPreservationFailed] = useState(false)
  useEffect(() => {
    let active = true
    const refresh = () => {
      setStatus(editorRecoveryStatus(vault, path))
      void editorRecoveryStore.list(vault, path).then(items => { if (active) setSnapshots(items) }).catch(() => {
        if (active) setError(t('editor.recovery.unavailable'))
      })
    }
    refresh()
    const unsubscribe = subscribeEditorRecovery(refresh)
    return () => { active = false; unsubscribe() }
  }, [vault, path, t])
  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try { await action() } catch { setError(t('editor.recovery.actionFailed')) } finally { setBusy(false) }
  }
  const restore = async () => {
    if (!preview) return
    const expected = { vault, path, content: preview.original }
    const unchanged = () => current.current.vault === expected.vault && current.current.path === expected.path && (current.current.getCurrentContent?.() ?? current.current.content) === expected.content
    if (!unchanged()) { setError(t('editor.recovery.changed')); return }
    const preserved = await editorRecoveryStore.record({ ...expected, id: crypto.randomUUID(), savedAt: Date.now(), persisted: false })
    if (!preserved.stored || preserved.snapshot?.content !== expected.content) {
      setPreservationFailed(true)
      setError(t('editor.recovery.actionFailed'))
      return
    }
    setPreservationFailed(false)
    if (!unchanged()) { setError(t('editor.recovery.changed')); return }
    onRestore(preview.snapshot.content)
    trackEvent('editor_recovery_restored')
    setOpen(false)
    setPreview(null)
  }
  const saveCopy = async () => {
    const latest = current.current
    const copyPath = joinVaultPath(latest.vault, `recovered-${crypto.randomUUID()}.md`)
    await persistNewNote({ vaultPath: latest.vault, path: copyPath, content: latest.getCurrentContent?.() ?? latest.content })
    trackEvent('editor_recovery_copy_saved')
    setError(t('editor.saveStatus.copySaved', { path: copyPath }))
  }
  const pending = snapshots.some(item => !item.persisted && item.content !== content)
  const showStatus = pending || status.storageFailed || status.saveFailed || (error && !open)
  return <>
    {(props.showTrigger !== false || showStatus) && <div className="flex flex-wrap items-center gap-2 px-4 py-1 text-xs border-b">
    {props.showTrigger !== false && <Button variant="ghost" size="sm" onClick={() => { setOpen(true); setPreview(null) }}>{t('editor.recovery.history')}</Button>}
    {pending && <span>{t('editor.recovery.pending')}</span>}
    {status.storageFailed && <span role="status">{t('editor.recovery.unavailable')}</span>}
    {status.saveFailed && <>
      <span role="alert">{t('editor.saveStatus.failed')}</span>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => { await onRetry() })}>{t('editor.saveStatus.retry')}</Button>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(() => writeClipboardText(current.current.getCurrentContent?.() ?? current.current.content))}>{t('editor.saveStatus.copy')}</Button>
      <Button size="sm" variant="outline" disabled={busy || !vault} onClick={() => void run(saveCopy)}>{t('editor.saveStatus.saveCopy')}</Button>
    </>}
    {error && !open && <span role="alert">{error}</span>}
    </div>}
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent aria-describedby={undefined} className="max-h-[80vh] overflow-auto">
        <DialogHeader><DialogTitle>{t('editor.recovery.history')}</DialogTitle></DialogHeader>
        {snapshots.length === 0 && <p>{t('editor.recovery.empty')}</p>}
        {snapshots.map(snapshot => <div key={snapshot.id} className="flex items-center gap-2">
          <span>{new Date(snapshot.savedAt).toLocaleString(locale)}</span>
          <span>{t(snapshot.persisted ? 'editor.saveStatus.localSaved' : 'editor.recovery.pending')}</span>
          <Button size="sm" variant="outline" onClick={() => setPreview({ snapshot, original: current.current.getCurrentContent?.() ?? current.current.content })}>{t('editor.recovery.preview')}</Button>
          {!snapshot.persisted && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(async () => {
            await editorRecoveryStore.discard(snapshot.id)
            setSnapshots(await editorRecoveryStore.list(vault, path))
            if (preview?.snapshot.id === snapshot.id) setPreview(null)
          })}>{t('editor.recovery.discard')}</Button>}
        </div>)}
        {preview && <>
          <Textarea readOnly value={preview.snapshot.content} aria-label={t('editor.recovery.preview')} className="min-h-48 font-mono" />
          <Button disabled={busy} onClick={() => void run(restore)}>{t('editor.recovery.restore')}</Button>
        </>}
        {error && <p role="alert">{error}</p>}
        {preservationFailed && <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(() => writeClipboardText(current.current.getCurrentContent?.() ?? current.current.content))}>{t('editor.saveStatus.copy')}</Button>
          <Button size="sm" variant="outline" disabled={busy || !vault} onClick={() => void run(saveCopy)}>{t('editor.saveStatus.saveCopy')}</Button>
        </div>}
      </DialogContent>
    </Dialog>
  </>
}
