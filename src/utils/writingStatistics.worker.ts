/// <reference lib="webworker" />

import { countWritingText, markdownWritingText } from './writingStatistics'
import type { WritingStatisticsRequest, WritingStatisticsResponse } from './writingStatisticsCounter'

const ctx = self as DedicatedWorkerGlobalScope
ctx.onmessage = (event: MessageEvent<WritingStatisticsRequest>) => {
  const { requestId, source, markdown } = event.data
  const response: WritingStatisticsResponse = {
    requestId,
    statistics: countWritingText(markdown ? markdownWritingText(source) : source),
  }
  ctx.postMessage(response)
}
