---
type: ADR
id: "0185"
title: "Pane-scoped editor workflows"
status: active
date: 2026-11-30
supersedes: "0179"
---

## Context

ADR-0179 establishes open-note tabs and defers split editing. Cross-note writing now needs two distinct open notes without duplicating app-level tabs, AI workspace state, or filesystem persistence.

## Decision

Supersede only ADR-0179's split-pane deferral; retain its navigation and sidebar decisions.

- `SplitEditor` owns at most two stable pane identities and one global tab bar. A note can occupy only one pane. Choosing an already visible note focuses its owner.
- Each pane owns its BlockNote instance, raw mode, find state, selection and scroll position. Pane mode changes do not write the shared raw-mode preference.
- Route global editing commands to the focused pane synchronously. Keep path-filtered flush delegates for both panes so background content reaches the existing per-note save queues.
- Scope DOM queries, focus claims and asynchronous content-swap generations to their owner. A vault transition must not mount an old path with a new vault identity.
- Reconcile closed tabs and confirmed renames without guessing note identity from titles or content. Keep commit-diff and conflict actions attached to their matching active note.
- Keep a single app-level AI workspace. Focus presentation temporarily hides navigation and auxiliary panels through presentation markers; it does not change persisted layout settings or remount the panes.

## Consequences

The first split implementation selects a second Markdown/text note from existing tabs. Binary and spreadsheet files remain single-surface workflows. Closing a split keeps the notes open in the app tab model. Tests must distinguish focused command ownership from all-pane save ownership.
