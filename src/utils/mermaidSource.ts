const TIMELINE_HEADER_PATTERN = /^\s*timeline(?:\s+(?:LR|TD))?\b/iu
const TIMELINE_PERIOD_DELIMITER_PATTERN = /^(\s*)(.*?)(:\s+.*)$/u
const TIMELINE_NON_PERIOD_LINE_PATTERN = /^\s*(?:$|%%|#|title\b|section\b|accTitle\s*:|accDescr\s*:|accDescr\s*\{|\})/iu

function isTimelineDiagram(diagram: string): boolean {
  const firstStatement = diagram.split(/\r?\n/u).map(line => line.trim()).find(line => line.length > 0 && !line.startsWith('%%'))
  return typeof firstStatement === 'string' && TIMELINE_HEADER_PATTERN.test(firstStatement)
}

function encodeTimelinePeriodLabelColons(line: string): string {
  if (TIMELINE_NON_PERIOD_LINE_PATTERN.test(line)) return line
  const match = TIMELINE_PERIOD_DELIMITER_PATTERN.exec(line)
  if (!match) return line
  const [, indent, periodLabel, rest] = match
  if (!periodLabel.trim().includes(':')) return line
  return `${indent}${periodLabel.replaceAll(':', '&#58;')}${rest}`
}

/** Presentation/validation compatibility only; never rewrite the stored source. */
export function normalizeTimelinePeriodLabelsForRender(diagram: string): string {
  return isTimelineDiagram(diagram) ? diagram.split('\n').map(encodeTimelinePeriodLabelColons).join('\n') : diagram
}
