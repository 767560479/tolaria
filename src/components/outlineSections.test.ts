import { describe, expect, it } from 'vitest'
import { adjacentSectionHeading, editorSectionRange, planSectionLevelChange, planSectionMove } from './outlineSections'

const heading = (id: string, level: number) => ({ id, type: 'heading', props: { level } })
const blocks = [heading('title', 1), heading('a', 2), { id: 'text', type: 'paragraph' }, heading('a-child', 3), { id: 'image', type: 'image' }, heading('b', 2), { id: 'table', type: 'table' }]

describe('outline section planning', () => {
  it('includes all body blocks and descendant headings until the next peer', () => {
    expect(editorSectionRange(blocks, 'a')).toEqual({ start: 1, end: 5, level: 2 })
    expect(editorSectionRange(blocks, 'b')).toEqual({ start: 5, end: 7, level: 2 })
  })

  it('protects the H1 title and rejects non-heading selections', () => {
    expect(editorSectionRange(blocks, 'title')).toBeNull()
    expect(editorSectionRange(blocks, 'image')).toBeNull()
    expect(planSectionMove(blocks, 'a', 'title', 'before')).toBeNull()
  })

  it('moves a complete section after the full target section', () => {
    expect(planSectionMove(blocks, 'a', 'b', 'after')).toEqual({ ids: ['a', 'text', 'a-child', 'image'], anchor: 'table', placement: 'after' })
  })

  it('rejects moving a section into its own descendants and detects no-ops', () => {
    expect(planSectionMove(blocks, 'a', 'a-child', 'after')).toBeNull()
    expect(planSectionMove(blocks, 'a', 'b', 'before')).toBeNull()
  })

  it('changes all descendant heading levels together without creating another H1', () => {
    expect(planSectionLevelChange(blocks, 'a', 1)).toEqual([{ id: 'a', level: 3 }, { id: 'a-child', level: 4 }])
    expect(planSectionLevelChange(blocks, 'a', -1)).toBeNull()
    expect(planSectionLevelChange([heading('x', 5), heading('child', 6)], 'x', 1)).toBeNull()
  })

  it('finds peer sections without crossing the parent boundary', () => {
    expect(adjacentSectionHeading(blocks, 'a', 1)).toBe('b')
    expect(adjacentSectionHeading(blocks, 'b', -1)).toBe('a')
    expect(adjacentSectionHeading(blocks, 'a-child', -1)).toBeNull()
  })
})
