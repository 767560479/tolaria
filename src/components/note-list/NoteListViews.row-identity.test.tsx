import { render, screen } from '@testing-library/react'
import { Profiler, useEffect } from 'react'
import { VirtuosoMockContext } from 'react-virtuoso'
import { describe, expect, it, vi } from 'vitest'
import { makeEntry } from '../../test-utils/noteListTestUtils'
import type { VaultEntry } from '../../types'
import { ListView } from './NoteListViews'

vi.unmock('react-virtuoso')

describe('ListView row identity', () => {
  it('keeps real virtualized rows mounted when a property change reorders the list and is undone', () => {
    const alpha = makeEntry({ path: '/a.md', title: 'Alpha' })
    const beta = makeEntry({ path: '/b.md', title: 'Beta' })
    const gamma = makeEntry({ path: '/c.md', title: 'Gamma' })
    const mounts = new Map<string, number>()
    let commits = 0

    function Row({ entry }: { entry: VaultEntry }) {
      useEffect(() => { mounts.set(entry.path, (mounts.get(entry.path) ?? 0) + 1) }, [entry.path])
      return <span>{entry.title}</span>
    }
    const renderItem = (entry: VaultEntry) => <Row entry={entry} />
    const list = (entries: VaultEntry[]) => (
      <VirtuosoMockContext.Provider value={{ viewportHeight: 600, itemHeight: 40 }}>
        <Profiler id="note-list" onRender={() => { commits += 1 }}>
          <ListView searched={entries} query="" renderItem={renderItem} />
        </Profiler>
      </VirtuosoMockContext.Provider>
    )
    const view = render(list([alpha, beta, gamma]))
    const alphaRow = screen.getByText('Alpha')
    const betaRow = screen.getByText('Beta')
    commits = 0

    view.rerender(list([{ ...beta, properties: { priority: 'high' } }, alpha, gamma]))
    expect(screen.getByText('Alpha')).toBe(alphaRow)
    expect(screen.getByText('Beta')).toBe(betaRow)
    expect(commits).toBeLessThanOrEqual(4)
    commits = 0

    view.rerender(list([alpha, beta, gamma]))
    expect(screen.getByText('Alpha')).toBe(alphaRow)
    expect(screen.getByText('Beta')).toBe(betaRow)
    expect([...mounts.values()]).toEqual([1, 1, 1])
    expect(commits).toBeLessThanOrEqual(4)
  })
})
