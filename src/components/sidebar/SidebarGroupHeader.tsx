import type { ReactNode } from 'react'
import { CaretDown, CaretRight } from '@phosphor-icons/react'
import { SidebarCountPill } from '../SidebarParts'
import { Button } from '../ui/button'
import { SIDEBAR_GROUP_HEADER_PADDING } from './sidebarStyles'

interface SidebarGroupHeaderProps {
  label: string
  collapsed: boolean
  onToggle: () => void
  count?: number
  children?: ReactNode
}

export function SidebarGroupHeader({
  label,
  collapsed,
  onToggle,
  count,
  children,
}: SidebarGroupHeaderProps) {
  return (
    <div
      className="flex w-full items-center justify-between text-muted-foreground"
      style={{ padding: count != null ? SIDEBAR_GROUP_HEADER_PADDING.withCount : SIDEBAR_GROUP_HEADER_PADDING.regular }}
    >
      <Button
        type="button"
        variant="ghost"
        className="h-auto min-w-0 flex-1 select-none justify-start gap-1.5 rounded-none p-0 text-muted-foreground hover:bg-transparent hover:text-foreground"
        onClick={onToggle}
      >
        {collapsed ? <CaretRight size={12} /> : <CaretDown size={12} />}
        <span className="text-[11px] font-semibold" style={{ letterSpacing: 0.5 }}>{label}</span>
      </Button>
      {children ?? (count != null && (
        <SidebarCountPill count={count} className="text-muted-foreground" compact style={{ background: 'var(--muted)' }} />
      ))}
    </div>
  )
}
