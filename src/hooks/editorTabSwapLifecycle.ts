import { useEffect, useRef, type MutableRefObject } from 'react'
import type { useCreateBlockNote } from '@blocknote/react'
import { invalidatePendingSwap } from './editorSwapToken'

export function useLatestRef<T>(value: T): MutableRefObject<T> {
  const ref = useRef(value)
  useEffect(() => {
    ref.current = value
  }, [value])
  return ref
}

export function useEditorMountState(
  editor: ReturnType<typeof useCreateBlockNote>,
  editorMountedRef: MutableRefObject<boolean>,
  pendingSwapRef: MutableRefObject<(() => void) | null>,
  swapSeqRef?: MutableRefObject<number>,
) {
  useEffect(() => {
    let disposed = false
    if (editor.prosemirrorView) {
      editorMountedRef.current = true
    }
    const cleanup: unknown = editor.onMount(() => {
      if (disposed) return
      editorMountedRef.current = true
      if (pendingSwapRef.current) {
        const swap = pendingSwapRef.current
        pendingSwapRef.current = null
        queueMicrotask(() => { if (!disposed) swap() })
      }
    })
    return () => {
      disposed = true
      editorMountedRef.current = false
      if (swapSeqRef) invalidatePendingSwap({ pendingSwapRef, swapSeqRef })
      else pendingSwapRef.current = null
      if (typeof cleanup === 'function') cleanup()
    }
  }, [editor, editorMountedRef, pendingSwapRef, swapSeqRef])
}
