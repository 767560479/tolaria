import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeEntry } from '../test-utils/noteListTestUtils'
import { BreadcrumbBar } from './BreadcrumbBar'

const entry = makeEntry({ path: '/test.md', filename: 'test.md', title: 'Test', hasH1: true })
const props = { wordCount: 10, showDiffToggle: false, diffMode: false, diffLoading: false }

describe('BreadcrumbBar overflow measurement', () => {
  const frames = new Map<number, FrameRequestCallback>()
  const resizeCallbacks = new Set<() => void>()
  let frameId = 0
  let width = 600
  let actionWidth = 100
  let rects: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    frames.clear()
    resizeCallbacks.clear()
    width = 600
    actionWidth = 100
    vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation(callback => {
      frames.set(++frameId, callback)
      return frameId
    })
    vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(id => { frames.delete(id) })
    vi.stubGlobal('ResizeObserver', class {
      constructor(private callback: () => void) { resizeCallbacks.add(callback) }
      observe() {}
      disconnect() { resizeCallbacks.delete(this.callback) }
    })
    rects = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.classList.contains('breadcrumb-bar__actions')) {
        return DOMRect.fromRect({ x: width - actionWidth, width: actionWidth, height: 52 })
      }
      const naturalWidth = this.classList.contains('breadcrumb-bar__title-content')
        ? (this.textContent?.length ?? 0) * 8 : 100
      return DOMRect.fromRect({ x: 0, width: naturalWidth, height: 52 })
    })
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('breadcrumb-bar__actions') ? actionWidth : 0
    })
  })

  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

  async function settle() {
    await act(async () => {})
    act(() => {
      const pending = [...frames.values()]
      frames.clear()
      pending.forEach(callback => callback(0))
    })
    await act(async () => {})
  }

  it('does not measure or replace its observers when only the note body changes', async () => {
    const view = render(<BreadcrumbBar {...props} entry={entry} content="# Test\n\nBody" />)
    await settle()
    const observers = [...resizeCallbacks]
    rects.mockClear()

    view.rerender(<BreadcrumbBar {...props} entry={entry} content="# Test\n\nBody changed" />)
    await settle()

    expect(rects).not.toHaveBeenCalled()
    expect([...resizeCallbacks]).toEqual(observers)
    expect(frames.size).toBe(0)
  })

  it('collapses after the visible filename grows without a resize event', async () => {
    const view = render(<BreadcrumbBar {...props} entry={entry} />)
    await settle()
    const actions = view.container.querySelector('.breadcrumb-bar__actions')
    expect(actions).toHaveAttribute('data-overflow-collapsed', 'false')
    rects.mockClear()

    view.rerender(<BreadcrumbBar {...props} entry={{ ...entry, filename: `${'long title '.repeat(9)}.md` }} />)
    await settle()

    expect(actions).toHaveAttribute('data-overflow-collapsed', 'true')
    expect(rects).toHaveBeenCalled()
    expect(frames.size).toBe(0)
  })

  it('rechecks overflow when a toolbar action is added', async () => {
    const view = render(<BreadcrumbBar {...props} entry={entry} />)
    await settle()
    actionWidth = 550
    rects.mockClear()

    view.rerender(<BreadcrumbBar {...props} entry={entry} onToggleFavorite={() => {}} />)
    await settle()

    expect(view.container.querySelector('.breadcrumb-bar__actions')).toHaveAttribute('data-overflow-collapsed', 'true')
    expect(rects).toHaveBeenCalled()
    expect(frames.size).toBe(0)
  })

  it('collapses and expands when the breadcrumb width changes', async () => {
    const view = render(<BreadcrumbBar {...props} entry={entry} />)
    await settle()
    const actions = view.container.querySelector('.breadcrumb-bar__actions')
    width = 150
    act(() => resizeCallbacks.forEach(callback => callback()))
    await settle()
    expect(actions).toHaveAttribute('data-overflow-collapsed', 'true')

    width = 600
    act(() => resizeCallbacks.forEach(callback => callback()))
    await settle()
    expect(actions).toHaveAttribute('data-overflow-collapsed', 'false')
    expect(frames.size).toBe(0)
  })
})
