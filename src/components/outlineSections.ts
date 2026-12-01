import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import type { TolariaBlockNoteEditor } from './tolariaBlockNoteDom'
import type { CollapsibleBlock } from './tolariaCollapsedSections'
import { blockHeadingLevel } from './tolariaCollapsedSections'
import { runSideMenuAction } from './tolariaSideMenuBlocks'

export interface SectionRange { start: number; end: number; level: number }
export interface SectionMove { ids: string[]; anchor: string; placement: 'before' | 'after' }
type BodyHeadingLevel = 2 | 3 | 4 | 5 | 6
function isBodyHeadingLevel(value: number): value is BodyHeadingLevel { return value === 2 || value === 3 || value === 4 || value === 5 || value === 6 }
export function editorSectionRange(blocks: readonly CollapsibleBlock[], id: string): SectionRange | null {
  const start = blocks.findIndex(block => block.id === id)
  const level = blockHeadingLevel(blocks.at(start))
  if (start < 0 || level === null || level < 2) return null
  let end = start + 1
  while (end < blocks.length) {
    const nextLevel = blockHeadingLevel(blocks.at(end))
    if (nextLevel !== null && nextLevel <= level) break
    end += 1
  }
  return { start, end, level }
}

export function planSectionMove(blocks: readonly CollapsibleBlock[], id: string, target: string, placement: 'before' | 'after'): SectionMove | null {
  const source = editorSectionRange(blocks, id)
  const destination = editorSectionRange(blocks, target)
  if (!source || !destination || (destination.start >= source.start && destination.start < source.end)) return null
  const allIds = blocks.map(block => typeof block.id === 'string' ? block.id : '')
  if (allIds.some(value => !value) || new Set(allIds).size !== allIds.length) return null
  const ids = allIds.slice(source.start, source.end)
  const moving = new Set(ids)
  const targets = allIds.slice(destination.start, destination.end).filter(value => !moving.has(value))
  const anchor = placement === 'before' ? targets.at(0) : targets.at(-1)
  if (!anchor) return null
  const remainder = allIds.filter(value => !moving.has(value))
  const index = remainder.indexOf(anchor) + (placement === 'after' ? 1 : 0)
  remainder.splice(index, 0, ...ids)
  return remainder.every((value, position) => value === allIds.at(position)) ? null : { ids, anchor, placement }
}

export function planSectionLevelChange(blocks: readonly CollapsibleBlock[], id: string, delta: 1 | -1): { id: string; level: BodyHeadingLevel }[] | null {
  const range = editorSectionRange(blocks, id)
  if (!range) return null
  const updates: { id: string; level: BodyHeadingLevel }[] = []
  let valid = true
  const visit = (items: readonly CollapsibleBlock[]) => {
    for (const block of items) {
      const level = blockHeadingLevel(block)
      if (level !== null) {
        const nextLevel = level + delta
        if (typeof block.id !== 'string' || !isBodyHeadingLevel(nextLevel)) valid = false
        else updates.push({ id: block.id, level: nextLevel })
      }
      if (block.children) visit(block.children)
    }
  }
  visit(blocks.slice(range.start, range.end))
  return valid && new Set(updates.map(update => update.id)).size === updates.length ? updates : null
}

export function adjacentSectionHeading(blocks: readonly CollapsibleBlock[], id: string, direction: 1 | -1): string | null {
  const range = editorSectionRange(blocks, id)
  if (!range) return null
  for (let index = direction === 1 ? range.end : range.start - 1; index >= 0 && index < blocks.length; index += direction) {
    const block = blocks.at(index)
    const level = blockHeadingLevel(block)
    if (level !== null && level < range.level) return null
    if (level === range.level && typeof block?.id === 'string') return block.id
  }
  return null
}

export function moveEditorSection(editor: TolariaBlockNoteEditor, id: string, target: string, placement: 'before' | 'after'): boolean {
  if (editor.isEditable === false) return false
  let changed = false
  runSideMenuAction(() => editor.transact(() => {
    const blocks = editor.document
    const plan = planSectionMove(blocks, id, target, placement)
    if (!plan) return
    const selectedIds = new Set(plan.ids)
    const selected = blocks.filter(block => selectedIds.has(block.id))
    editor.removeBlocks(plan.ids)
    editor.insertBlocks(selected, plan.anchor, plan.placement)
    changed = true
  }))
  return changed
}

export function changeEditorSectionLevel(editor: TolariaBlockNoteEditor, id: string, delta: 1 | -1): boolean {
  if (editor.isEditable === false) return false
  let changed = false
  runSideMenuAction(() => editor.transact(transaction => {
    const plan = planSectionLevelChange(editor.document, id, delta)
    if (!plan) return
    const levels = new Map(plan.map(update => [update.id, update.level]))
    const changes: { position: number; node: ProseMirrorNode; level: BodyHeadingLevel }[] = []
    transaction.doc.descendants((node, position) => {
      const id: unknown = node.attrs.id
      if (typeof id !== 'string') return true
      const level = levels.get(id)
      if (level === undefined) return true
      if (node.firstChild?.type.name === 'heading') changes.push({ position: position + 1, node: node.firstChild, level })
      return true
    })
    if (changes.length !== plan.length) return
    for (const change of changes) transaction.setNodeMarkup(change.position, undefined, { ...change.node.attrs, level: change.level })
    changed = true
  }))
  return changed
}
