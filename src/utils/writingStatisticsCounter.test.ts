import { afterEach, describe, expect, it, vi } from 'vitest'
import { countWritingTextAsync, type WritingStatisticsRequest, type WritingStatisticsResponse } from './writingStatisticsCounter'
import { countWritingText, markdownWritingText } from './writingStatistics'

class StatisticsWorker {
  static instances: StatisticsWorker[] = []
  onmessage: ((event: MessageEvent<WritingStatisticsResponse>) => void) | null = null
  onerror: (() => void) | null = null
  postMessage = vi.fn<(request: WritingStatisticsRequest) => void>()
  terminate = vi.fn()
  constructor() { StatisticsWorker.instances.push(this) }
}

afterEach(() => {
  vi.unstubAllGlobals()
  StatisticsWorker.instances = []
})

describe('asynchronous writing statistics', () => {
  it('keeps complete Unicode and Markdown counting semantics without a worker', async () => {
    vi.stubGlobal('Worker', undefined)
    const source = '# 你好 **world** 👨‍👩‍👧‍👦 e\u0301\n'.repeat(500)
    expect(await countWritingTextAsync(source, true)).toEqual(countWritingText(markdownWritingText(source)))
  })

  it('counts long sources in a worker and accepts only the matching response', async () => {
    vi.stubGlobal('Worker', StatisticsWorker)
    const source = '# 你好 **world** 👨‍👩‍👧‍👦 e\u0301\n'.repeat(500)
    const result = countWritingTextAsync(source, true)
    const worker = StatisticsWorker.instances[0]
    const request = worker.postMessage.mock.calls[0][0]
    expect(request).toEqual({ requestId: expect.any(Number), source, markdown: true })
    const statistics = countWritingText(markdownWritingText(source))
    worker.onmessage?.({ data: { requestId: request.requestId + 1, statistics } } as MessageEvent<WritingStatisticsResponse>)
    expect(worker.terminate).not.toHaveBeenCalled()
    worker.onmessage?.({ data: { requestId: request.requestId, statistics } } as MessageEvent<WritingStatisticsResponse>)
    expect(await result).toEqual(statistics)
    expect(worker.terminate).toHaveBeenCalledOnce()
  })

  it('terminates outdated work and ignores a late response after cancellation', async () => {
    vi.stubGlobal('Worker', StatisticsWorker)
    const controller = new AbortController()
    const result = countWritingTextAsync('long source '.repeat(1000), false, controller.signal)
    const worker = StatisticsWorker.instances[0]
    const request = worker.postMessage.mock.calls[0][0]
    controller.abort()
    worker.onmessage?.({ data: { requestId: request.requestId, statistics: { characters: 1, han: 0, words: 1 } } } as MessageEvent<WritingStatisticsResponse>)
    expect(await result).toBeNull()
    expect(worker.terminate).toHaveBeenCalledOnce()
    expect(await countWritingTextAsync('already cancelled', false, controller.signal)).toBeNull()
  })

  it('falls back to accurate counts if the worker cannot start or fails', async () => {
    const source = '你好 café 👨‍👩‍👧‍👦\n'.repeat(1000)
    vi.stubGlobal('Worker', class { constructor() { throw new Error('unavailable') } })
    expect(await countWritingTextAsync(source, false)).toEqual(countWritingText(source))
    vi.stubGlobal('Worker', StatisticsWorker)
    const result = countWritingTextAsync(source, false)
    StatisticsWorker.instances[0].onerror?.()
    expect(await result).toEqual(countWritingText(source))
  })
})
