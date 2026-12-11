import { act, fireEvent, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useMultiSelect } from '../../hooks/useMultiSelect'
import { makeEntry } from '../../test-utils/noteListTestUtils'
import { useMultiSelectKeyboard } from './useMultiSelectKeyboard'

const entries = [makeEntry({ path: '/a.md' }), makeEntry({ path: '/b.md' })]

function appendFocusable(parent: HTMLElement = document.body): HTMLDivElement {
  const element = document.createElement('div')
  element.tabIndex = 0
  parent.appendChild(element)
  return element
}

function renderKeyboard(isEntityView = false) {
  const noteList = appendFocusable()
  const onBulkDelete = vi.fn()
  const onBulkOrganize = vi.fn()
  const { result } = renderHook(() => {
    const multiSelect = useMultiSelect(entries)
    useMultiSelectKeyboard({
      multiSelect,
      isEntityView,
      containerRef: { current: noteList },
      enableActionShortcuts: true,
      onBulkDelete,
      onBulkOrganize,
    })
    return multiSelect
  })
  return { noteList, result, onBulkDelete, onBulkOrganize }
}

function press(key: string, modifier: 'ctrlKey' | 'metaKey' = 'ctrlKey', prevented = false) {
  const event = new KeyboardEvent('keydown', { key, [modifier]: true, bubbles: true, cancelable: true })
  if (prevented) event.preventDefault()
  act(() => { (document.activeElement ?? window).dispatchEvent(event) })
  return event
}

describe('note-list keyboard ownership', () => {
  afterEach(() => { document.body.replaceChildren() })

  it.each(['ctrlKey', 'metaKey'] as const)('selects visible notes from a focused list with %s+A', (modifier) => {
    const { noteList, result } = renderKeyboard()
    appendFocusable(noteList).focus()
    const event = press('a', modifier)
    expect([...result.current.selectedPaths]).toEqual(['/a.md', '/b.md'])
    expect(event.defaultPrevented).toBe(true)
  })

  it.each(['outside', 'sheet', 'whiteboard'])('leaves select-all to the focused %s surface', (kind) => {
    const { result } = renderKeyboard()
    const surface = appendFocusable()
    if (kind === 'sheet') surface.dataset.testid = 'sheet-editor'
    if (kind === 'whiteboard') surface.className = 'tldraw-whiteboard'
    appendFocusable(surface).focus()
    const event = press('a')
    expect(result.current.selectedPaths.size).toBe(0)
    expect(event.defaultPrevented).toBe(false)
  })

  it('leaves text selection alone inside a list input', () => {
    const { noteList, result } = renderKeyboard()
    const input = document.createElement('input')
    noteList.appendChild(input)
    input.focus()
    expect(press('a').defaultPrevented).toBe(false)
    expect(result.current.selectedPaths.size).toBe(0)
  })

  it('does not reprocess an already consumed select-all event', () => {
    const { noteList, result } = renderKeyboard()
    noteList.focus()
    press('a', 'ctrlKey', true)
    expect(result.current.selectedPaths.size).toBe(0)
  })

  it('does not select all in an entity neighborhood', () => {
    const { noteList, result } = renderKeyboard(true)
    noteList.focus()
    expect(press('a').defaultPrevented).toBe(false)
    expect(result.current.selectedPaths.size).toBe(0)
  })

  it.each(['sheet', 'whiteboard', 'input', 'contenteditable'])('keeps bulk actions away from a focused %s', (kind) => {
    const { result, onBulkDelete, onBulkOrganize } = renderKeyboard()
    act(() => { result.current.selectAll() })
    const surface = appendFocusable()
    if (kind === 'sheet') surface.dataset.testid = 'sheet-editor'
    if (kind === 'whiteboard') surface.className = 'tldraw-whiteboard'
    if (kind === 'contenteditable') surface.setAttribute('contenteditable', 'true')
    if (kind === 'input') {
      const input = document.createElement('input')
      surface.appendChild(input)
      input.focus()
    } else appendFocusable(surface).focus()
    for (const key of ['Backspace', 'Delete', 'e']) expect(press(key).defaultPrevented).toBe(false)
    expect(onBulkDelete).not.toHaveBeenCalled()
    expect(onBulkOrganize).not.toHaveBeenCalled()
    expect(result.current.selectedPaths.size).toBe(2)
  })

  it('keeps list bulk delete, organize and Escape selection clearing', () => {
    const { noteList, result, onBulkDelete, onBulkOrganize } = renderKeyboard()
    noteList.focus()
    press('a')
    for (const key of ['Backspace', 'Delete', 'e']) expect(press(key).defaultPrevented).toBe(true)
    expect(onBulkDelete).toHaveBeenCalledTimes(2)
    expect(onBulkOrganize).toHaveBeenCalledOnce()
    fireEvent.keyDown(noteList, { key: 'Escape' })
    expect(result.current.selectedPaths.size).toBe(0)
  })
})
