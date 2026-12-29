import { markdownLanguage } from '@codemirror/lang-markdown'
import { markdownToHTML } from '@blocknote/core'
type MarkdownTree = ReturnType<typeof markdownLanguage.parser.parse>

interface LinkToken {
  from: number
  to: number
  key: string
  reference: boolean
}

export interface MarkdownReferenceAnchor {
  sourceFrom: number
  sourceTo: number
  renderedFrom: number
  renderedTo: number
  atomic?: boolean
}

function referenceLabel(value: string): string {
  return value.replace(/\\([\p{P}\p{S}])/gu, '$1').trim().replace(/\s+/gu, ' ').toLowerCase()
}

function destination(value: string): string {
  const unwrapped = value.startsWith('<') ? value.slice(1, -1) : value
  return unwrapped.replace(/\\([\p{P}\p{S}])/gu, '$1')
}

function visibleLabel(value: string): string {
  if (!/[&*_`~<\\]/u.test(value)) return referenceLabel(value)
  const parsed = new DOMParser().parseFromString(markdownToHTML(value), 'text/html')
  return referenceLabel(parsed.body.textContent ?? '')
}

function definitions(source: string, tree: MarkdownTree): Map<string, string> {
  const result = new Map<string, string>()
  tree.iterate({ enter(node) {
    if (node.name !== 'LinkReference') return
    const label = node.node.getChild('LinkLabel')
    const url = node.node.getChild('URL')
    if (!label || !url) return false
    const key = referenceLabel(source.slice(label.from + 1, label.to - 1))
    if (!result.has(key)) result.set(key, destination(source.slice(url.from, url.to)))
    return false
  } })
  return result
}

function linkTokens(source: string): LinkToken[] {
  const tree = markdownLanguage.parser.parse(source)
  const refs = definitions(source, tree)
  const tokens: LinkToken[] = []
  tree.iterate({ enter(node) {
    if (node.name === 'LinkReference') return false
    if (node.name !== 'Link' && node.name !== 'Image') return
    const marks = node.node.getChildren('LinkMark')
    const opening = marks[0]
    const closing = marks[1]
    if (!opening || !closing) return false
    const label = source.slice(opening.to, closing.from)
    const url = node.node.getChild('URL')
    const ref = node.node.getChild('LinkLabel')
    const refText = ref ? source.slice(ref.from + 1, ref.to - 1) || label : label
    const href = url ? destination(source.slice(url.from, url.to)) : refs.get(referenceLabel(refText))
    if (href !== undefined) tokens.push({
      from: node.from,
      to: node.to,
      key: `${node.name}\u0000${visibleLabel(label)}\u0000${href}`,
      reference: !url,
    })
    return false
  } })
  return tokens
}

/** Match semantic link anchors; unmatched/ambiguous tokens never consume a different link. */
export function markdownReferenceAnchors(source: string, rendered: string): MarkdownReferenceAnchor[] {
  if (!/^[ \t]{0,3}\[[^\]\r\n]+\]:/mu.test(source)) return []
  const sourceTokens = linkTokens(source)
  if (!sourceTokens.some(token => token.reference)) return []
  const renderedTokens = linkTokens(rendered)
  const sourceGroups = groupTokens(sourceTokens)
  const renderedGroups = groupTokens(renderedTokens)
  const consumed = new Map<string, number>()
  let renderedEnd = 0
  const anchors: MarkdownReferenceAnchor[] = []
  for (const token of sourceTokens) {
    const matching = renderedGroups.get(token.key) ?? []
    if (matching.length !== sourceGroups.get(token.key)?.length) continue
    const index = consumed.get(token.key) ?? 0
    consumed.set(token.key, index + 1)
    const target = matching[index]
    if (!target || target.from < renderedEnd) continue
    anchors.push({
      sourceFrom: token.from,
      sourceTo: token.to,
      renderedFrom: target.from,
      renderedTo: target.to,
      ...(token.reference ? { atomic: true } : {}),
    })
    renderedEnd = target.to
  }
  return anchors
}

function groupTokens(tokens: LinkToken[]): Map<string, LinkToken[]> {
  const groups = new Map<string, LinkToken[]>()
  for (const token of tokens) {
    const group = groups.get(token.key) ?? []
    group.push(token)
    groups.set(token.key, group)
  }
  return groups
}
