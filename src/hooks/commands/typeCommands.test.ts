import { describe, expect, it, vi } from 'vitest'
import { buildTypeCommands, pluralizeType } from './typeCommands'

describe('type label pluralization', () => {
  it.each(['项目', 'API接口', 'Project计划', '计划2', '任务😀', ''])('preserves a non-Latin ending in %s', (type) => {
    expect(pluralizeType(type)).toBe(type)
  })

  it.each([
    ['Project', 'Projects'], ['Person', 'People'], ['Responsibility', 'Responsibilities'],
    ['Address', 'Addresses'], ['City', 'Cities'], ['Key', 'Keys'], ['计划Project', '计划Projects'],
    ['Café', 'Cafés'],
  ])('keeps English plural rules for %s', (type, expected) => {
    expect(pluralizeType(type)).toBe(expected)
  })

  it('uses the unchanged Chinese type in navigation commands', () => {
    const onSelect = vi.fn()
    const command = buildTypeCommands(['项目'], vi.fn(), onSelect).find(({ id }) => id === 'list-项目')
    expect(command?.label).toBe('List 项目')
    command?.execute()
    expect(onSelect).toHaveBeenCalledWith({ kind: 'sectionGroup', type: '项目' })
  })
})
