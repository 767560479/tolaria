import { describe, expect, it } from 'vitest'
import { createEditorSaveQueue } from './editorSaveQueue'

describe('per-note save queue', () => {
  it('flushes different notes without losing either revision', async () => {
    const saved: string[] = []
    const queue = createEditorSaveQueue(async item => { saved.push(item.content) })
    queue.set({ vault: 'v', path: 'A', content: 'one' })
    queue.set({ vault: 'v', path: 'B', content: 'two' })
    await queue.flush()
    expect(saved).toEqual(['one', 'two'])
    expect(queue.pending()).toEqual([])
  })
  it('serializes revisions and preserves a newer edit while a save completes', async () => {
    let release = () => {}
    const wait = new Promise<void>(resolve => { release = resolve })
    const saved: string[] = []
    const queue = createEditorSaveQueue(async item => { if (item.content === 'one') await wait; saved.push(item.content) })
    queue.set({ vault: 'v', path: 'A', content: 'one' })
    const first = queue.flush()
    queue.set({ vault: 'v', path: 'A', content: 'two' })
    release()
    await first
    expect(queue.pending().map(item => item.content)).toEqual(['two'])
    await queue.flush()
    expect(saved).toEqual(['one', 'two'])
  })
})

it('uses distinct owning vault identities for otherwise equal paths', async () => {
  const saved: string[] = []
  const queue = createEditorSaveQueue(async item => { saved.push(item.vault) })
  queue.set({ vault: 'V', path: 'A', content: 'one' })
  queue.set({ vault: 'v', path: 'A', content: 'two' })
  await queue.flush({ vault: 'V', path: 'A' })
  expect(saved).toEqual(['V'])
  expect(queue.pending().map(item => item.vault)).toEqual(['v'])
})

function deferred() {
  let resolve = () => {}
  let reject: (error: Error) => void = () => {}
  const promise = new Promise<void>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

it('coalesces two next-revision waiters and never overlaps a subsequent revision', async () => {
  const gates = { A: deferred(), B: deferred(), C: deferred() }
  const writes: string[] = []
  let active = 0
  let maximumActive = 0
  const queue = createEditorSaveQueue(async item => {
    writes.push(item.content)
    active++
    maximumActive = Math.max(maximumActive, active)
    await gates[item.content as keyof typeof gates].promise
    active--
  })
  const revision = (content: string) => ({ vault: 'v', path: 'note', content })
  queue.set(revision('A'))
  const first = queue.flush()
  queue.set(revision('B'))
  const second = queue.flush()
  const duplicate = queue.flush()
  gates.A.resolve()
  await first
  await Promise.resolve()
  expect(writes).toEqual(['A', 'B'])
  queue.set(revision('C'))
  const third = queue.flush()
  gates.B.resolve()
  await Promise.all([second, duplicate])
  gates.C.resolve()
  await third
  expect(writes).toEqual(['A', 'B', 'C'])
  expect(maximumActive).toBe(1)
})

it('attempts a requested newer revision after its predecessor fails', async () => {
  const gate = deferred()
  const writes: string[] = []
  const queue = createEditorSaveQueue(async item => {
    writes.push(item.content)
    if (item.content === 'A') await gate.promise
  })
  queue.set({ vault: 'v', path: 'note', content: 'A' })
  const first = queue.flush()
  queue.set({ vault: 'v', path: 'note', content: 'B' })
  const second = queue.flush()
  const settled = Promise.allSettled([first, second])
  gate.reject(new Error('Transient failure'))
  const results = await settled
  expect(results[0].status).toBe('rejected')
  expect(results[1]).toEqual({ status: 'fulfilled', value: true })
  expect(writes).toEqual(['A', 'B'])
  expect(queue.pending()).toEqual([])
  expect(queue.failures()).toEqual([])
})
