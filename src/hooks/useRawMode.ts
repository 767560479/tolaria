import { useState, useCallback, useEffect, useRef, useLayoutEffect } from 'react'
import { getVaultConfig, updateVaultConfigField, subscribeVaultConfig } from '../utils/vaultConfigStore'
import { trackEvent } from '../lib/telemetry'

interface UseRawModeParams {
  scopeKey?: string
  activeTabPath: string | null
  /** Flush pending WYSIWYG edits to disk before entering raw mode. */
  onFlushPending?: () => Promise<boolean>
  /** Called synchronously before raw mode is deactivated, so the caller can
   *  flush any debounced raw-editor content into tab state. */
  onBeforeRawEnd?: () => void
}

function loadEditorMode(): boolean {
  return getVaultConfig().editor_mode === 'raw'
}

/**
 * Manages raw editor mode state.
 * The mode preference persists across tab switches and is stored in vault config.
 */
export function useRawMode({ activeTabPath, onFlushPending, onBeforeRawEnd, scopeKey }: UseRawModeParams) {
  const [rawEnabled, setRawEnabled] = useState(loadEditorMode)

  const currentIdentity = useRef({ activeTabPath, scopeKey })
  useLayoutEffect(() => {
    currentIdentity.current = { activeTabPath, scopeKey }
  }, [activeTabPath, scopeKey])

  // Re-sync when vault config becomes available (e.g. after initial load)
  useEffect(() => {
    if (scopeKey !== undefined) return
    return subscribeVaultConfig(() => {
      const stored = getVaultConfig().editor_mode
      setRawEnabled(stored === 'raw')
    })
  }, [scopeKey])

  const rawMode = rawEnabled && activeTabPath !== null

  const handleToggleRaw = useCallback(async () => {
    trackEvent('raw_mode_toggled')
    if (rawEnabled) {
      onBeforeRawEnd?.()
      setRawEnabled(false)
      if (scopeKey === undefined) updateVaultConfigField('editor_mode', 'preview')
    } else {
      const identity = currentIdentity.current
      await onFlushPending?.()
      if (identity.activeTabPath !== currentIdentity.current.activeTabPath || identity.scopeKey !== currentIdentity.current.scopeKey) return
      setRawEnabled(true)
      if (scopeKey === undefined) updateVaultConfigField('editor_mode', 'raw')
    }
  }, [rawEnabled, onFlushPending, onBeforeRawEnd, scopeKey])

  return { rawMode, handleToggleRaw }
}
