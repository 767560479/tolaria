import { describe, expect, it } from 'vitest'
import { pruneRecoverySnapshots, recordRecoverySnapshot, type RecoverySnapshot } from './editorRecoveryStore'
const snapshot = (id: string, persisted = false): RecoverySnapshot => ({ id, vault: 'V', path: 'A.md', content: id, savedAt: Number(id), persisted })
describe('recovery snapshot policy', () => {
  it('never downgrades a persisted duplicate', () => {
    const saved = snapshot('1', true)
    expect(recordRecoverySnapshot([saved], { ...saved, id: '2', persisted: false })).toEqual([saved])
  })
  it('keeps case-sensitive note identities isolated', () => {
    const saved = snapshot('1')
    expect(recordRecoverySnapshot([saved], { ...saved, id: '2', path: 'a.md' })).toHaveLength(2)
  })
  it('retains thirty snapshots per note preferentially keeping pending revisions', () => {
    const items = Array.from({ length: 32 }, (_, i) => snapshot(String(i + 1), i !== 0))
    const kept = pruneRecoverySnapshots(items)
    expect(kept).toHaveLength(30)
    expect(kept.some(item => item.id === '1')).toBe(true)
    expect(kept.some(item => item.id === '32')).toBe(true)
  })
})

// Storage failures remain caller-visible so disk persistence can continue independently.
describe('recovery store operations', () => {
  it('acknowledges only matching content and discards only pending history', async () => {
    const { createRecoveryStore } = await import('./editorRecoveryStore')
    let items = [snapshot('1'), snapshot('2')]
    const store = createRecoveryStore({ update: async transform => (items = transform(items)) })
    await store.acknowledge('V', 'A.md', '1')
    await store.discard('1')
    await store.discard('2')
    expect(items).toEqual([{ ...snapshot('1'), persisted: true }])
  })
  it('moves only a confirmed note identity', async () => {
    const { createRecoveryStore } = await import('./editorRecoveryStore')
    let items = [snapshot('1'), { ...snapshot('2'), vault: 'other' }]
    const store = createRecoveryStore({ update: async transform => (items = transform(items)) })
    await store.rename('V', 'A.md', 'new.md')
    expect((await store.list('V', 'new.md')).map(item => item.id)).toEqual(['1'])
    expect((await store.list('other', 'A.md')).map(item => item.id)).toEqual(['2'])
  })
  it('reports unavailable/quota storage without pretending the snapshot succeeded', async () => {
    const { createRecoveryStore } = await import('./editorRecoveryStore')
    const store = createRecoveryStore({ update: async () => { throw new Error('QuotaExceededError') } })
    await expect(store.record(snapshot('1'))).rejects.toThrow('QuotaExceededError')
  })
  it('enforces byte retention', () => {
    expect(pruneRecoverySnapshots([snapshot('1')], 1)).toEqual([])
  })
})

it('reports that an oversized current snapshot was not preserved', async () => {
  const { createRecoveryStore } = await import('./editorRecoveryStore')
  let items: RecoverySnapshot[] = []
  const store = createRecoveryStore({ update: async transform => (items = transform(items)) }, { maxBytes: 1 })
  const result = await store.record(snapshot('1'))
  expect(result).toEqual({ stored: false, snapshot: null })
  expect(items).toEqual([])
})

it('keeps the latest successful history alongside new pending work after thirty edits', async () => {
  const { createRecoveryStore } = await import('./editorRecoveryStore')
  let items: RecoverySnapshot[] = []
  const store = createRecoveryStore({ update: async transform => (items = transform(items)) })
  for (let i = 1; i <= 35; i++) await store.record(snapshot(String(i)))
  await store.record(snapshot('35', true))
  await store.record(snapshot('36'))
  expect(items).toHaveLength(30)
  expect(items).toContainEqual(snapshot('35', true))
  expect(items).toContainEqual(snapshot('36'))
})

it('reports the retained snapshot for both a new record and a deduplicated record', async () => {
  const { createRecoveryStore } = await import('./editorRecoveryStore')
  let items: RecoverySnapshot[] = []
  const store = createRecoveryStore({ update: async transform => (items = transform(items)) })
  const first = snapshot('1', true)
  await expect(store.record(first)).resolves.toEqual({ stored: true, snapshot: first })
  await expect(store.record({ ...first, id: 'duplicate', persisted: false })).resolves.toEqual({ stored: true, snapshot: first })
  expect(items).toEqual([first])
})
