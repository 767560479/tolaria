import { createContext, useContext, useMemo, useState, type ReactNode, type RefCallback } from 'react'
import { createPortal } from 'react-dom'

const WritingStatusContext = createContext<{
  target: HTMLDivElement | null
  setTarget: RefCallback<HTMLDivElement>
}>({ target: null, setTarget: () => {} })

export function WritingStatusProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<HTMLDivElement | null>(null)
  const value = useMemo(() => ({ target, setTarget }), [target])
  return <WritingStatusContext.Provider value={value}>{children}</WritingStatusContext.Provider>
}

export function WritingStatusSlot() {
  const { setTarget } = useContext(WritingStatusContext)
  return <div ref={setTarget} className="min-w-0 empty:hidden" />
}

export function WritingStatusPortal({ children }: { children: ReactNode }) {
  const { target } = useContext(WritingStatusContext)
  return target ? createPortal(children, target) : null
}
