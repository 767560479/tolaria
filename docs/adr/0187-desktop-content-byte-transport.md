---
type: ADR
id: "0187"
title: "Desktop content byte transport"
status: active
date: 2026-12-11
related: "0184"
---

## Context

Pasted image conversion previously built a per-byte JavaScript string, a Base64 string and a JSON request before Rust decoded the original bytes. Large note saves also serialized the complete note through JSON. Those copies increase WebView memory pressure and input stalls.

## Decision

- Send local image files to `save_image_bytes` as raw Tauri request bodies. Send notes longer than 256 Ki UTF-16 code units to `save_note_content_bytes` as raw UTF-8 bodies; retain the JSON command for smaller notes.
- Carry only the path and image filename in Base64-encoded UTF-8 headers, preserving non-ASCII values in ASCII-only HTTP headers. Reject absent or malformed headers, JSON bodies on byte commands and invalid note UTF-8 before writes.
- Reuse the existing writable-note boundary and image asset scope. The transport does not authorize a new vault or change attachment naming and sanitization.
- Preserve PicGo routing and analytics. This decision changes the local attachment route; it does not claim to optimize PicGo's payload protocol.
- Keep save queue acknowledgement, retry and recovery ownership unchanged. A successful transport promise acknowledges only its captured revision.

## Consequences

Large local payloads avoid JSON/Base64 amplification. Raw note decoding still owns one UTF-8 string for the existing save implementation. Desktop commands and renderer code must ship together; the fixture desktop bridge implements both routes for browser regression tests. Native runtime validation remains necessary in addition to browser mocks.
