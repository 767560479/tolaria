import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { DndContext, DragOverlay, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { DotsSixVertical, DotsThree } from '@phosphor-icons/react'
import type { Node as PMNode } from '@tiptap/pm/model'
import { Button } from './ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './ui/dropdown-menu'
import { translate, type AppLocale } from '../lib/i18n'
import { trackEvent } from '../lib/telemetry'
import { cn } from '../lib/utils'
import type { TolariaBlockNoteEditor } from './tolariaBlockNoteDom'
import { adjacentSectionHeading, changeEditorSectionLevel, moveEditorSection, planSectionLevelChange } from './outlineSections'
import { resolveTocItemBlockId, type TocItem } from './tableOfContentsModel'

interface DragProps { editor: TolariaBlockNoteEditor; children: ReactNode }

export function OutlineDragSurface({ editor, children }: DragProps) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }))
  const session = useRef<{ doc: PMNode; id: string } | null>(null)
  const alive = useRef(true)
  const [preview, setPreview] = useState<string | null>(null)
  useEffect(() => { alive.current = true; return () => { alive.current = false; session.current = null } }, [])
  const finish = (event: DragEndEvent) => {
    if (!alive.current) return
    const captured = session.current
    session.current = null
    setPreview(null)
    const target = event.over?.data.current?.blockId
    if (!captured || captured.doc !== editor.prosemirrorState.doc || typeof target !== 'string') return
    if (moveEditorSection(editor, captured.id, target, event.delta.y >= 0 ? 'after' : 'before')) {
      trackEvent('editor_outline_section_changed', { operation: 'move', source: 'drag' })
    }
  }
  return <DndContext sensors={sensors} onDragStart={event => {
    const id = event.active.data.current?.blockId
    if (typeof id !== 'string') return
    session.current = { id, doc: editor.prosemirrorState.doc }
    const title = event.active.data.current?.title
    setPreview(typeof title === 'string' ? title : null)
  }} onDragEnd={finish} onDragCancel={() => { session.current = null; setPreview(null) }}>
    {children}
    <DragOverlay>{preview && <div className="max-w-64 truncate rounded border border-border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-md">{preview}</div>}</DragOverlay>
  </DndContext>
}

interface RowProps {
  editor: TolariaBlockNoteEditor
  item: TocItem
  noteTitle: string
  locale: AppLocale
  children: ReactNode
  style: CSSProperties
}

export function OutlineEditableRow({ editor, item, noteTitle, locale, children, style }: RowProps) {
  const blockId = resolveTocItemBlockId(noteTitle, item, editor.document)
  const enabled = Boolean(blockId && item.level > 1)
  const drag = useDraggable({ id: item.id, disabled: !enabled, data: { blockId, title: item.title } })
  const drop = useDroppable({ id: item.id, disabled: !enabled, data: { blockId } })
  const dragRef = drag.setNodeRef
  const dropRef = drop.setNodeRef
  const bind = useCallback((node: HTMLDivElement | null) => { dragRef(node); dropRef(node) }, [dragRef, dropRef])
  const up = blockId ? adjacentSectionHeading(editor.document, blockId, -1) : null
  const down = blockId ? adjacentSectionHeading(editor.document, blockId, 1) : null
  const move = (direction: 1 | -1) => {
    if (!blockId) return
    const target = adjacentSectionHeading(editor.document, blockId, direction)
    if (target && moveEditorSection(editor, blockId, target, direction === -1 ? 'before' : 'after')) trackEvent('editor_outline_section_changed', { operation: 'move', source: 'menu' })
  }
  const level = (delta: 1 | -1) => {
    if (blockId && changeEditorSectionLevel(editor, blockId, delta)) trackEvent('editor_outline_section_changed', { operation: 'level', delta })
  }
  return <div ref={bind} style={style} className={cn('group relative flex items-center gap-1 rounded text-foreground transition-colors hover:bg-accent', drag.isDragging && 'opacity-40', drop.isOver && 'ring-1 ring-primary')}>
    {children}
    {enabled && <div className="flex shrink-0 items-center opacity-0 group-hover:opacity-100 focus-within:opacity-100">
      <Button size="icon-xs" variant="ghost" aria-label={translate(locale, 'editor.outline.drag')} title={translate(locale, 'editor.outline.drag')} {...drag.attributes} {...drag.listeners}><DotsSixVertical aria-hidden="true" /></Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button size="icon-xs" variant="ghost" aria-label={translate(locale, 'editor.outline.actions')}><DotsThree aria-hidden="true" /></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem disabled={!up} onSelect={() => move(-1)}>{translate(locale, 'editor.outline.moveUp')}</DropdownMenuItem>
          <DropdownMenuItem disabled={!down} onSelect={() => move(1)}>{translate(locale, 'editor.outline.moveDown')}</DropdownMenuItem>
          <DropdownMenuItem disabled={!blockId || !planSectionLevelChange(editor.document, blockId, -1)} onSelect={() => level(-1)}>{translate(locale, 'editor.outline.promote')}</DropdownMenuItem>
          <DropdownMenuItem disabled={!blockId || !planSectionLevelChange(editor.document, blockId, 1)} onSelect={() => level(1)}>{translate(locale, 'editor.outline.demote')}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>}
  </div>
}
