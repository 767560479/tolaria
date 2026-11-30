import { useEffect, useState } from 'react'
import { notePathsMatch } from '../utils/notePathIdentity'

export interface EditorContentPathSignal {
  path: string | null
  version: number
}

export function useEditorContentPathSignal(expectedPath: string | null): EditorContentPathSignal {
  const [contentSignal, setContentSignal] = useState<EditorContentPathSignal>({ path: null, version: 0 })

  useEffect(() => {
    const handleTabSwapped = (event: Event) => {
      const path = event instanceof CustomEvent && typeof event.detail?.path === 'string'
        ? event.detail.path
        : null
      if (path && notePathsMatch(path, expectedPath)) {
        setContentSignal((current) => ({ path, version: current.version + 1 }))
      }
    }

    window.addEventListener('laputa:editor-tab-swapped', handleTabSwapped)
    return () => window.removeEventListener('laputa:editor-tab-swapped', handleTabSwapped)
  }, [expectedPath])

  return contentSignal
}
