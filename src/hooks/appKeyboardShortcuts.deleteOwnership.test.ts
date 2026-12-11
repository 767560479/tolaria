import { afterEach, describe, expect, it, vi } from 'vitest'
import { handleAppKeyboardEvent, type KeyboardActions } from './appKeyboardShortcuts'
import { resetAppCommandDispatchStateForTests } from './appCommandDispatcher'

function makeActions(): KeyboardActions {
  return {
    activeTabPathRef: { current: '/vault/budget.md' },
    onQuickOpen: vi.fn(), onCommandPalette: vi.fn(), onSearch: vi.fn(), onCreateNote: vi.fn(),
    onSave: vi.fn(), onOpenSettings: vi.fn(), onDeleteNote: vi.fn(), onArchiveNote: vi.fn(),
    onSetViewMode: vi.fn(), onZoomIn: vi.fn(), onZoomOut: vi.fn(), onZoomReset: vi.fn(),
    onPastePlainText: vi.fn(),
  }
}

function shortcut(key: string): KeyboardEvent {
  return new KeyboardEvent('keydown', {
    key, code: key, ctrlKey: true, metaKey: true, bubbles: true, cancelable: true,
  })
}

function focusInside(kind: string) {
  const surface = document.createElement('div')
  if (kind === 'sheet') surface.dataset.testid = 'sheet-editor'
  if (kind === 'whiteboard') surface.className = 'tldraw-whiteboard'
  const child = document.createElement('div')
  child.tabIndex = 0
  surface.appendChild(child)
  document.body.appendChild(surface)
  child.focus()
}

describe('global delete shortcut ownership', () => {
  afterEach(() => {
    document.body.replaceChildren()
    resetAppCommandDispatchStateForTests()
  })

  it.each(['sheet', 'whiteboard'])('leaves delete keys to a focused %s', (kind) => {
    focusInside(kind)
    const actions = makeActions()
    const event = shortcut('Backspace')
    handleAppKeyboardEvent(actions, event)
    expect(actions.onDeleteNote).not.toHaveBeenCalled()
    expect(event.defaultPrevented).toBe(false)
  })

  it.each(['sheet', 'whiteboard'])('does not delete selected list notes from a focused %s', (kind) => {
    focusInside(kind)
    const actions = makeActions()
    const deleteSelected = vi.fn()
    actions.multiSelectionCommandRef = { current: { selectedPaths: ['/a.md', '/b.md'], deleteSelected } }
    handleAppKeyboardEvent(actions, shortcut('Backspace'))
    expect(deleteSelected).not.toHaveBeenCalled()
    expect(actions.onDeleteNote).not.toHaveBeenCalled()
  })

  it('still deletes the current note outside editing surfaces', () => {
    focusInside('outside')
    const actions = makeActions()
    const event = shortcut('Backspace')
    handleAppKeyboardEvent(actions, event)
    expect(actions.onDeleteNote).toHaveBeenCalledWith('/vault/budget.md')
    expect(event.defaultPrevented).toBe(true)
  })

  it.each(['sheet', 'whiteboard'])('does not organize selected list notes from a focused %s', (kind) => {
    focusInside(kind)
    const actions = makeActions()
    const organizeSelected = vi.fn()
    actions.multiSelectionCommandRef = { current: { selectedPaths: ['/a.md', '/b.md'], organizeSelected } }
    const event = shortcut('e')
    handleAppKeyboardEvent(actions, event)
    expect(organizeSelected).not.toHaveBeenCalled()
    expect(event.defaultPrevented).toBe(false)
  })
})
