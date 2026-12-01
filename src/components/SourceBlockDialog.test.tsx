import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SourceBlockDialog } from './SourceBlockDialog'

vi.mock('../hooks/useAppPreferences', () => ({ useAppLocale: () => 'en' }))

describe('SourceBlockDialog', () => {
  it('previews draft changes and applies only after explicit confirmation', async () => {
    const onApply = vi.fn(() => true)
    const onClose = vi.fn()
    render(<SourceBlockDialog kind="html" source="old" onApply={onApply} onClose={onClose} renderPreview={value => <output>{value}</output>} />)
    fireEvent.change(screen.getByTestId('source-block-input'), { target: { value: 'new' } })
    expect(screen.getByText('new', { selector: 'output' })).toBeInTheDocument()
    expect(onApply).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('source-block-apply'))
    await waitFor(() => expect(onApply).toHaveBeenCalledWith('new', 'old'))
    expect(onClose).toHaveBeenCalled()
  })

  it('cancels without modifying the live block', () => {
    const onApply = vi.fn()
    const onClose = vi.fn()
    render(<SourceBlockDialog kind="html" source="old" onApply={onApply} onClose={onClose} renderPreview={() => null} />)
    fireEvent.change(screen.getByTestId('source-block-input'), { target: { value: 'discard me' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onApply).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalled()
  })

  it('keeps a stale draft available instead of overwriting newer content', async () => {
    const onClose = vi.fn()
    render(<SourceBlockDialog kind="html" source="old" onApply={() => false} onClose={onClose} renderPreview={() => null} />)
    fireEvent.click(screen.getByTestId('source-block-apply'))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('does not apply after cancellation while asynchronous validation is running', async () => {
    let finish: (valid: boolean) => void = () => {}
    const validate = () => new Promise<boolean>(resolve => { finish = resolve })
    const onApply = vi.fn(() => true)
    const { unmount } = render(<SourceBlockDialog kind="mermaid" source="graph LR" validate={validate} onApply={onApply} onClose={() => {}} renderPreview={() => null} />)
    fireEvent.click(screen.getByTestId('source-block-apply'))
    unmount()
    finish(true)
    await Promise.resolve()
    expect(onApply).not.toHaveBeenCalled()
  })

  it('shows invalid Mermaid source without applying it', async () => {
    const onApply = vi.fn(() => true)
    render(<SourceBlockDialog kind="mermaid" source="invalid" validate={async () => false} onApply={onApply} onClose={() => {}} renderPreview={() => null} />)
    fireEvent.click(screen.getByTestId('source-block-apply'))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(onApply).not.toHaveBeenCalled()
  })
})
