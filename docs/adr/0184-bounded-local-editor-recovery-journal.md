---
type: ADR
id: "0184"
title: "Bounded local editor recovery journal"
status: active
date: 2026-11-30
related: "0183"
---

## Context

An editor buffer and an in-flight disk save can contain different revisions. A note switch or a second pane must not replace another note's pending save. Failed disk writes also need an explicit recovery path without claiming that Git or the filesystem has persisted a draft.

## Decision

- Keep Markdown files authoritative. Serialize disk saves per owning vault and normalized, case-preserving note identity, with immutable content captured for each revision.
- Record a best-effort recovery journal in renderer IndexedDB. Keep at most 30 revisions per note and a 32 MiB journal budget, prioritizing the latest pending and persisted revisions when pruning. This is local recovery storage, not a synchronized backup.
- Acknowledge the exact revision successfully written. An older success must not clear newer pending edits or a newer failure.
- Offer local history, preview, restore and discard. Before restore, retain the current buffer as a new recovery revision and revalidate the source. Refuse restore if that preservation fails or the note changes.
- Keep retry, copy-unsaved-Markdown and save-recovery-copy actions available for failed saves. A saved recovery copy uses the existing note-creation path in the owning vault.
- Migrate recovery identity only after a confirmed rename. Storage unavailability must be visible but must not prevent ordinary file saves.

## Consequences

Recovery is bounded and can be unavailable or cleared with application/browser storage. It does not guarantee survival before the first snapshot completes and does not replace filesystem or Git backups. Save status distinguishes local file persistence from pending edits; it makes no claim about remote synchronization.
