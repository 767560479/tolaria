export function installFixtureVaultDesktopBridgeInBrowser(): void {
  const dispatchBrowserMenuCommand =
    window.__laputaTest?.dispatchBrowserMenuCommand
    ?? (() => { throw new Error('Tolaria test bridge is missing dispatchBrowserMenuCommand') })

  const specialHandlers: Record<string, (args?: Record<string, unknown>) => unknown> = {
    trigger_menu_command: (args) => {
      dispatchBrowserMenuCommand(String(args?.id ?? ''))
      return null
    },
  }

  type ByteInvokeOptions = { headers?: Record<string, string> }
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
  const decodeHeader = (options: ByteInvokeOptions | undefined, name: string): string => {
    const encoded = options?.headers?.[name]
    if (encoded === undefined) throw new Error(`Missing byte header: ${name}`)
    return decoder.decode(Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0)))
  }

  const byteCommands: Record<string, {
    command: string
    decode: (args: Uint8Array, options?: ByteInvokeOptions) => Record<string, unknown>
  }> = {
    save_note_content_bytes: {
      command: 'save_note_content',
      decode: (args, options) => ({
        path: decodeHeader(options, 'x-tolaria-note-path'),
        content: decoder.decode(args),
      }),
    },
    save_image_bytes: {
      command: 'save_image',
      decode: (args, options) => ({
        vaultPath: decodeHeader(options, 'x-tolaria-vault-path'),
        filename: decodeHeader(options, 'x-tolaria-image-filename'),
        data: btoa(Array.from(args, (byte) => String.fromCharCode(byte)).join('')),
      }),
    },
  }

  const invoke = (
    command: string,
    args?: Record<string, unknown> | Uint8Array,
    options?: ByteInvokeOptions,
  ): unknown => {
    if (ArrayBuffer.isView(args)) {
      const byteCommand = byteCommands[command]
      if (!byteCommand) throw new Error(`Unexpected byte body: ${command}`)
      const bytes = new Uint8Array(args.buffer, args.byteOffset, args.byteLength)
      return invoke(byteCommand.command, byteCommand.decode(bytes, options))
    }
    const handler = specialHandlers[command] ?? window.__mockHandlers?.[command]
    if (!handler) throw new Error(`Unhandled invoke: ${command}`)
    return handler(args)
  }

  Object.defineProperty(window, '__TAURI__', {
    configurable: true,
    value: {},
  })
  Object.defineProperty(window, '__TAURI_INTERNALS__', {
    configurable: true,
    value: { invoke },
  })
}
