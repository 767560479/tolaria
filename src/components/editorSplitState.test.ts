import { describe, expect, it } from 'vitest'
import { createSplitState, reduceSplitState } from './editorSplitState'

describe('split editor routing', () => {
  it('migrates background and chained renames without duplicate panes', () => {
    const split = reduceSplitState(createSplitState('/a.md', 'v'), { type: 'split', path: '/b.md' })
    const renamed = reduceSplitState(split, { type: 'rename', oldPath: '/a.md', newPath: '/a2.md' })
    expect(renamed.paths).toEqual(['/a2.md', '/b.md'])
    expect(renamed.focused).toBe(1)
    const chained = reduceSplitState(renamed, { type: 'rename', oldPath: '/a2.md', newPath: '/a3.md' })
    expect(chained.paths).toEqual(['/a3.md', '/b.md'])
    const collision = reduceSplitState(chained, { type: 'rename', oldPath: '/a3.md', newPath: '/b.md' })
    expect(collision.paths.filter(Boolean)).toEqual(['/b.md'])
    expect(collision.paths[collision.focused]).toBe('/b.md')
  })
  it('opens distinct notes and routes existing notes to their owner', () => {
    const split = reduceSplitState(createSplitState('/a.md', 'v'), { type: 'split', path: '/b.md' })
    expect(split.paths).toEqual(['/a.md', '/b.md'])
    const primary = reduceSplitState(split, { type: 'open', path: '/a.md' })
    expect(primary.focused).toBe(0)
    expect(primary.paths).toEqual(split.paths)
  })
  it('replaces only the focused pane and keeps the survivor stable on collapse', () => {
    const split = reduceSplitState(createSplitState('/a.md', 'v'), { type: 'split', path: '/b.md' })
    const next = reduceSplitState(split, { type: 'open', path: '/c.md' })
    expect(next.paths).toEqual(['/a.md', '/c.md'])
    expect(reduceSplitState(next, { type: 'collapse' }).paths).toEqual([null, '/c.md'])
  })
  it('resets scope and reconciles actual closed tabs', () => {
    const split = reduceSplitState(createSplitState('/a.md', 'v'), { type: 'split', path: '/b.md' })
    expect(reduceSplitState(split, { type: 'reconcile', paths: ['/b.md'], active: '/b.md', scope: 'v' }).paths).toEqual([null, '/b.md'])
    expect(reduceSplitState(split, { type: 'reconcile', paths: ['/c.md'], active: '/c.md', scope: 'new' }).paths).toEqual(['/c.md', null])
  })
})
