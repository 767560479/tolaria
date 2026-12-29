/** Tauri IPC headers are ASCII; only small UTF-8 paths and filenames use base64. */
export function encodeIpcHeaders(values: Record<string, string>): Record<string, string> {
  const encoder = new TextEncoder()
  return Object.fromEntries(Object.entries(values).map(([name, value]) => [
    name,
    btoa(Array.from(encoder.encode(value), (byte) => String.fromCharCode(byte)).join('')),
  ]))
}
