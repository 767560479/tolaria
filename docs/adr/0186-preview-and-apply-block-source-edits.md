---
type: ADR
id: "0186"
title: "Preview and apply Mermaid and HTML block source edits"
status: active
date: 2026-11-30
supersedes: "0155"
---

## Context

ADR-0155 sends HTML source edits to the full raw editor. Small diagram and embedded HTML changes benefit from a bounded source preview while retaining the raw editor for exact Markdown work.

## Decision

- Add explicit source-edit dialogs for Mermaid and fenced HTML blocks in rich mode, using existing shadcn controls.
- Keep draft source outside the persisted block until Apply. Cancel leaves the document untouched.
- Validate Mermaid with the same source normalization used by rendering, while preserving the user's original source on disk.
- Keep HTML preview sandboxing, script policy and block height unchanged. A draft preview must not elevate script permissions.
- Before Apply, resolve the live block and verify its identity, type and original source. If it changed or disappeared, retain the draft and ask the user to reopen rather than writing into another block.
- Preserve raw-mode editing as an escape hatch, including blocked or unsupported markup.

## Consequences

ADR-0155's raw-only source-edit decision is superseded. Source dialogs provide review and explicit application; they do not introduce another persisted document format or change fenced Markdown round trips.
