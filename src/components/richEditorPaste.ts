import { applyPasteImport, beginPasteAdjustment, setPasteRetry } from './richEditorPasteAdjustment'
import { trackEvent } from '../lib/telemetry'
import { vaultAttachmentAssetUrl } from '../utils/vaultAttachments'
import {
  clipboardRemoteImages,
  importRemoteImages,
  type RemoteImageImportResult,
  type RemotePasteImage,
} from '../utils/remoteImagePaste'

type PasteHandlerOptions = {
  plainTextAsMarkdown?: boolean
  prioritizeMarkdownOverHTML?: boolean
}

export type PasteBlock = {
  children?: PasteBlock[]
  id?: string
  props?: Record<string, unknown>
  type?: string
}

export type RichPasteEditor = {
  document?: PasteBlock[]
  pasteText: (text: string) => boolean | undefined
  updateBlock?: (blockId: string, update: { props: { url: string } }) => void
}

export type RichEditorPasteContext = {
  defaultPasteHandler: (options?: PasteHandlerOptions) => boolean | undefined
  editor: RichPasteEditor
  event: ClipboardEvent
}

const EXPLICIT_MARKDOWN_TYPES = new Set(['blocknote/html', 'text/markdown'])
const BLOCKNOTE_HTML_MIME_TYPE = 'blocknote/html'
const HTML_MIME_TYPE = 'text/html'
const HTML_IMAGE_TAG_RE = /<img(?:\s|>|\/)/iu
const ANGLE_BRACKETED_TEXT_RE = /<[^<>\r\n]+>/u
const SPACED_LITERAL_ASTERISK_RE = /\S\s+\*\s+\S/u
const PREFIX_GLOB_ASTERISK_RE = /(?:^|\s)\*(?![*\s])[\w./-]+(?=\s|$)/u
const SUFFIX_GLOB_ASTERISK_RE = /(?:^|\s)[\w./-]+\*(?=\s|$)/u

type ImportRemoteImages = (request: {
  images: RemotePasteImage[]
  vaultPath: string
}) => Promise<RemoteImageImportResult>

type RichPasteHandlerOptions = {
  canApply?: () => boolean
  getVaultPath: () => string | undefined
  importImages?: ImportRemoteImages
  onRetryAvailable?: (retry: (() => Promise<void>) | null) => void
  onImportResult?: (result: Pick<RemoteImageImportResult, 'failedCount' | 'totalCount'>) => void
}

type ActiveRichPasteHandlerOptions = Omit<RichPasteHandlerOptions, 'getVaultPath'> & {
  vaultPath?: string
}

function hasExplicitMarkdownPayload(clipboardData: DataTransfer): boolean {
  return Array.from(clipboardData.types).some(type => EXPLICIT_MARKDOWN_TYPES.has(type))
}

function shouldPastePlainTextLiterally(text: string): boolean {
  return ANGLE_BRACKETED_TEXT_RE.test(text)
    || SPACED_LITERAL_ASTERISK_RE.test(text)
    || PREFIX_GLOB_ASTERISK_RE.test(text)
    || SUFFIX_GLOB_ASTERISK_RE.test(text)
}

function literalPlainText(clipboardData: DataTransfer | null): string | null {
  if (!clipboardData) return null

  const plainText = clipboardData.getData('text/plain')
  if (plainText.length === 0) return null
  if (hasExplicitMarkdownPayload(clipboardData)) return null
  if (!shouldPastePlainTextLiterally(plainText)) return null

  return plainText
}

function shouldPasteHTMLImagesFromHTML(clipboardData: DataTransfer | null): boolean {
  if (!clipboardData) return false
  if (Array.from(clipboardData.types).includes(BLOCKNOTE_HTML_MIME_TYPE)) return false

  return HTML_IMAGE_TAG_RE.test(clipboardData.getData(HTML_MIME_TYPE))
}

export function handleRichEditorPaste({
  defaultPasteHandler,
  editor,
  event,
}: RichEditorPasteContext): boolean | undefined {
  if (shouldPasteHTMLImagesFromHTML(event.clipboardData)) {
    return defaultPasteHandler({ prioritizeMarkdownOverHTML: false })
  }

  const plainText = literalPlainText(event.clipboardData)
  if (plainText) return editor.pasteText(plainText)

  return defaultPasteHandler()
}

function replaceRichImageBlockUrls(
  blocks: PasteBlock[],
  replacements: ReadonlyMap<string, string>,
  updateBlock: NonNullable<RichPasteEditor['updateBlock']>,
  vaultPath: string,
  targets: ReadonlyMap<string, string>,
): void {
  for (const block of blocks) {
    const url = block.type === 'image' ? block.props?.url : undefined
    if (typeof url === 'string' && typeof block.id === 'string') {
      const attachmentPath = targets.get(block.id) === url ? replacements.get(url) : undefined
      if (attachmentPath) {
        updateBlock(block.id, {
          props: { url: vaultAttachmentAssetUrl({ attachmentPath, vaultPath }) },
        })
      }
    }
    if (block.children) {
      replaceRichImageBlockUrls(block.children, replacements, updateBlock, vaultPath, targets)
    }
  }
}

function finishRichRemoteImageImport(
  context: RichEditorPasteContext,
  options: ActiveRichPasteHandlerOptions,
  result: RemoteImageImportResult,
  vaultPath: string,
  targets: ReadonlyMap<string, string>,
): void {
  const target = richImageRewriteTarget(context, options)
  if (target) {
    replaceRichImageBlockUrls(
      target.blocks,
      result.replacements,
      target.updateBlock,
      vaultPath,
      targets,
    )
  }
  options.onImportResult?.({
    failedCount: result.failedCount,
    totalCount: result.totalCount,
  })
  trackEvent('remote_images_paste_imported', {
    surface: 'rich_editor',
    total_count: result.totalCount,
    success_count: result.totalCount - result.failedCount,
    failure_count: result.failedCount,
  })
}

function richImageRewriteTarget(
  context: RichEditorPasteContext,
  options: ActiveRichPasteHandlerOptions,
): { blocks: PasteBlock[]; updateBlock: NonNullable<RichPasteEditor['updateBlock']> } | null {
  if (options.canApply?.() === false) return null
  const blocks = context.editor.document
  const updateBlock = context.editor.updateBlock?.bind(context.editor)
  if (!blocks || !updateBlock) return null
  return { blocks, updateBlock }
}

export function createRichEditorPasteHandler(
  options: RichPasteHandlerOptions,
): (context: RichEditorPasteContext) => boolean | undefined {
  return context => handleRemoteRichEditorPaste(context, {
    canApply: options.canApply,
    importImages: options.importImages,
    onImportResult: options.onImportResult,
    onRetryAvailable: options.onRetryAvailable,
    vaultPath: options.getVaultPath(),
  })
}

export function handleRemoteRichEditorPaste(
  context: RichEditorPasteContext,
  options: ActiveRichPasteHandlerOptions,
): boolean | undefined {
  const images = context.event.clipboardData
    ? clipboardRemoteImages(context.event.clipboardData)
    : []
  const finishAdjustment = beginPasteAdjustment(context.editor, context.event.clipboardData?.getData('text/plain') ?? '', options.canApply ?? (() => true))
  const beforeIds = new Set(imageBlocks(context.editor.document ?? []).map(block => block.id))
  let handled: boolean | undefined
  try { handled = handleRichEditorPaste(context) } finally { finishAdjustment() }
  if (images.length === 0 || !options.vaultPath) return handled

  const targets = new Map(imageBlocks(context.editor.document ?? [])
    .filter(block => !beforeIds.has(block.id))
    .map(block => [block.id!, String(block.props?.url)]))
  const vaultPath = options.vaultPath
  let running = false
  const retry = async () => {
    if (running || options.canApply?.() === false) return
    const live = new Map(imageBlocks(context.editor.document ?? []).map(block => [block.id, block.props?.url]))
    const pending = images.filter(image => [...targets].some(([id, url]) => url === image.url && live.get(id) === url))
    if (pending.length === 0) { options.onRetryAvailable?.(null); return }
    running = true
    try {
      const result = await (options.importImages ?? importRemoteImages)({ images: pending, vaultPath })
      applyPasteImport(context.editor, () => finishRichRemoteImageImport(context, options, result, vaultPath, targets))
      for (const [id, url] of targets) if (result.replacements.has(url)) targets.delete(id)
      options.onRetryAvailable?.(targets.size > 0 ? retry : null)
      setPasteRetry(context.editor, targets.size > 0 ? retry : null)
    } catch {
      options.onImportResult?.({ failedCount: pending.length, totalCount: pending.length })
      options.onRetryAvailable?.(retry)
      setPasteRetry(context.editor, retry)
    } finally {
      running = false
    }
  }
  void retry()
  return handled
}

function imageBlocks(blocks: PasteBlock[]): PasteBlock[] {
  return blocks.flatMap(block => [
    ...(block.type === 'image' && block.id ? [block] : []),
    ...imageBlocks(block.children ?? []),
  ])
}
