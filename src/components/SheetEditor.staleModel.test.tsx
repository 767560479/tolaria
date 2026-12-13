import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getIronCalcMock, resetSheetEditorTestState } from './SheetEditor.testUtils'
import { SheetEditor } from './SheetEditor'

const ironCalcMock = getIronCalcMock()
const sheetContent = '---\ntype: Sheet\n---\nMetric,January'
const sheetPath = '/vault/budget.md'

function listenLikeIronCalcResizeHandle(model: { getSelectedSheet: () => number }, signal: AbortSignal): unknown[] {
  const errors: unknown[] = []
  document.addEventListener('pointerup', () => {
    try {
      model.getSelectedSheet()
    } catch (error) {
      errors.push(error)
    }
  }, { signal })
  return errors
}

function renderSheetEditor() {
  return render(
    <SheetEditor
      content={sheetContent}
      path={sheetPath}
      onContentChange={vi.fn()}
    />,
  )
}

describe('SheetEditor stale workbook model recovery', () => {
  afterEach(() => {
    resetSheetEditorTestState()
  })

  it('does not surface stale workbook selection reads after native model release', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    renderSheetEditor()

    await screen.findByTestId('ironcalc-workbook')
    const formulaInput = screen.getByLabelText<HTMLInputElement>('Formula')
    ironCalcMock.state.lastModel?.free()

    try {
      expect(() => {
        fireEvent.input(formulaInput)
      }).not.toThrow()
      expect(warn).toHaveBeenCalledWith(
        '[sheet-editor] Skipped stale workbook selection read:',
        expect.any(Error),
      )
    } finally {
      warn.mockRestore()
    }
  })

  it('does not surface stale workbook pointer interactions after native model release', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    renderSheetEditor()

    const editor = await screen.findByTestId('sheet-editor')
    ironCalcMock.state.lastModel?.free()

    try {
      expect(() => {
        fireEvent.pointerDown(editor)
      }).not.toThrow()
      expect(warn).toHaveBeenCalledWith(
        '[sheet-editor] Skipped stale workbook interaction:',
        expect.any(Error),
      )
    } finally {
      warn.mockRestore()
    }
  })

  it('keeps replaced and closed workbook models usable by lingering IronCalc listeners', async () => {
    const listeners = new AbortController()
    const rendered = renderSheetEditor()
    await screen.findByTestId('ironcalc-workbook')
    const firstModel = ironCalcMock.state.lastModel
    if (!firstModel) throw new Error('Expected the first sheet workbook model')
    const firstModelErrors = listenLikeIronCalcResizeHandle(firstModel, listeners.signal)

    rendered.rerender(
      <SheetEditor
        content={'---\ntype: Sheet\n---\nMetric,February'}
        path="/vault/forecast.md"
        onContentChange={vi.fn()}
      />,
    )
    await waitFor(() => expect(ironCalcMock.state.modelConstructs).toBe(2))
    const secondModel = ironCalcMock.state.lastModel
    if (!secondModel || secondModel === firstModel) throw new Error('Expected a replacement workbook model')
    const secondModelErrors = listenLikeIronCalcResizeHandle(secondModel, listeners.signal)

    vi.useFakeTimers()
    try {
      act(() => {
        vi.runAllTimers()
      })
      rendered.unmount()
      act(() => {
        vi.runAllTimers()
      })
      fireEvent.pointerUp(document)
    } finally {
      listeners.abort()
      vi.useRealTimers()
    }

    expect(firstModelErrors).toEqual([])
    expect(secondModelErrors).toEqual([])
  })
})
