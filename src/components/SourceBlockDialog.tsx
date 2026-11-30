import { useDeferredValue, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useAppLocale } from '../hooks/useAppPreferences'
import { translate } from '../lib/i18n'
import { Button } from './ui/button'
import { Textarea } from './ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog'

interface SourceBlockDialogProps {
  kind: 'mermaid' | 'html'
  source: string
  onApply: (draft: string, original: string) => boolean
  onClose: () => void
  renderPreview: (draft: string) => ReactNode
  validate?: (source: string) => Promise<boolean>
}

export function SourceBlockDialog({ kind, source, onApply, onClose, renderPreview, validate }: SourceBlockDialogProps) {
  const locale = useAppLocale()
  const inputId = useId()
  const [original] = useState(source)
  const [draft, setDraft] = useState(source)
  const preview = useDeferredValue(draft)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<'invalid' | 'stale' | 'failed' | null>(null)
  const mounted = useRef(true)
  const request = useRef(0)
  const pending = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; request.current += 1 }
  }, [])

  const close = () => { request.current += 1; onClose() }
  const apply = async () => {
    if (pending.current) return
    pending.current = true
    const token = ++request.current
    setChecking(true)
    setError(null)
    try {
      const valid = validate ? await validate(draft) : true
      if (!mounted.current || request.current !== token) return
      if (!valid) { setError('invalid'); return }
      if (!onApply(draft, original)) { setError('stale'); return }
      close()
    } catch {
      if (mounted.current && request.current === token) setError('failed')
    } finally {
      pending.current = false
      if (mounted.current && request.current === token) setChecking(false)
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open) close() }}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-5xl" onKeyDown={event => event.stopPropagation()}>
        <DialogHeader>
          <DialogTitle>{translate(locale, 'editor.sourceBlock.title', { type: kind === 'html' ? 'HTML' : 'Mermaid' })}</DialogTitle>
          <DialogDescription>{translate(locale, 'editor.sourceBlock.description')}</DialogDescription>
        </DialogHeader>
        <div className="grid min-h-64 gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium" htmlFor={inputId}>{translate(locale, 'editor.sourceBlock.source')}</label>
            <Textarea id={inputId} autoFocus data-testid="source-block-input" disabled={checking} className="min-h-64 flex-1 font-mono text-sm" value={draft} onChange={event => { setDraft(event.target.value); setError(null) }} />
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <span className="text-sm font-medium">{translate(locale, 'editor.sourceBlock.preview')}</span>
            <div className="min-h-64 overflow-auto rounded-md border border-border p-3">{renderPreview(preview)}</div>
          </div>
        </div>
        {error && <p className="text-sm text-destructive" role="alert">{translate(locale, `editor.sourceBlock.${error}`)}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={close}>{translate(locale, 'common.cancel')}</Button>
          <Button data-testid="source-block-apply" disabled={checking} onClick={() => { void apply() }}>{translate(locale, checking ? 'editor.sourceBlock.checking' : 'editor.sourceBlock.apply')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
