import { countWritingText, markdownWritingText, type WritingStatistics } from './writingStatistics'

export interface WritingStatisticsRequest { requestId: number; source: string; markdown: boolean }
export interface WritingStatisticsResponse { requestId: number; statistics: WritingStatistics }

const WORKER_THRESHOLD = 10_000
let nextRequestId = 1

export function countWritingTextAsync(source: string, markdown: boolean, signal?: AbortSignal): Promise<WritingStatistics | null> {
  if (signal?.aborted) return Promise.resolve(null)
  const calculate = () => countWritingText(markdown ? markdownWritingText(source) : source)
  if (source.length < WORKER_THRESHOLD || typeof Worker === 'undefined') return Promise.resolve(calculate())

  return new Promise(resolve => {
    const requestId = nextRequestId++
    let settled = false
    let worker: Worker | null = null
    const complete = (statistics: WritingStatistics | null) => {
      if (settled) return
      settled = true
      worker?.terminate()
      signal?.removeEventListener('abort', cancel)
      resolve(statistics)
    }
    const cancel = () => complete(null)
    const fallback = () => { if (!settled) complete(calculate()) }
    signal?.addEventListener('abort', cancel, { once: true })
    try {
      worker = new Worker(new URL('./writingStatistics.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = (event: MessageEvent<WritingStatisticsResponse>) => {
        if (event.data.requestId === requestId) complete(event.data.statistics)
      }
      worker.onerror = fallback
      worker.onmessageerror = fallback
      const request: WritingStatisticsRequest = { requestId, source, markdown }
      worker.postMessage(request)
    } catch {
      fallback()
    }
  })
}
