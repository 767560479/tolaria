import { useRef } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { EditorWritingStatus } from './EditorWritingStatus'
import { StatusBar } from './StatusBar'
import { WritingStatusProvider } from './WritingStatusPortal'

function Harness({ content = '你好 hello world' }: { content?: string }) {
  const root = useRef<HTMLElement>(null)
  return <WritingStatusProvider>
    <section ref={root} data-testid="pane">
      <EditorWritingStatus key={content} path={content} content={content} plainText ready={false} rawMode={false} rootRef={root} />
    </section>
    <StatusBar noteCount={1} vaultPath="/test" vaults={[]} onSwitchVault={() => {}} gitFeaturesEnabled={false} />
  </WritingStatusProvider>
}

describe('writing statistics in the shared status bar', () => {
  it('keeps the compact count in the footer and opens details with the mouse', async () => {
    render(<Harness />)
    const footer = screen.getByTestId('status-bar')
    const trigger = within(footer).getByRole('button', { name: 'Writing statistics' })
    await waitFor(() => expect(trigger).toHaveTextContent('4 words'))
    expect(within(screen.getByTestId('pane')).queryByRole('status')).not.toBeInTheDocument()
    expect(screen.queryByText(/12 characters/)).not.toBeInTheDocument()
    fireEvent.click(trigger)
    expect(await screen.findByText(/12 characters · 2 Han · 2 words/)).toBeVisible()
  })

  it('replaces the previous note count and removes it when the editor closes', async () => {
    const view = render(<Harness />)
    view.rerender(<Harness content="one" />)
    await waitFor(() => expect(within(screen.getByTestId('status-bar')).getByRole('button', { name: 'Writing statistics' })).toHaveTextContent('1 word'))
    view.rerender(<StatusBar noteCount={1} vaultPath="/test" vaults={[]} onSwitchVault={() => {}} />)
    expect(screen.queryByRole('button', { name: 'Writing statistics' })).not.toBeInTheDocument()
  })
})
