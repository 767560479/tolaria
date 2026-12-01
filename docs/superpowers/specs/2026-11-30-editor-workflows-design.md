# Editor workflow improvements

Approved scope: the nine recommendations discussed on 2026-11-30, implemented locally in priority order. The user explicitly approved temporarily waiving CodeScene pre-edit checks. **Do not commit or push until CodeScene is restored and passes.** Codacy and all other applicable checks remain required. This record is task-specific; it does not change repository policy or lower thresholds.

## Shared constraints

- Keep Markdown files authoritative. Local recovery data is an auxiliary, bounded cache, never an automatic replacement for disk content.
- Reuse existing BlockNote, CodeMirror, shadcn/ui, safe-regex, clipboard, model-provider, and telemetry implementations. Add no dependencies.
- Preserve metadata, formatting, selection, undo history, and vault/path identity. Asynchronous results must not mutate a different note or overwrite intervening edits.
- All new visible copy belongs in `src/lib/locales/en.json` and every supported locale. Run `pnpm l10n:translate` and `pnpm l10n:validate`.
- Analytics contain action names and safe counts only, never note text, paths, selected text, prompts, or model output.
- Native Windows and browser QA are separate evidence. Passing mocked tests is not native verification.

## 1. Recovery and local history

Persist edited Markdown snapshots in IndexedDB, keyed by owning vault identity and canonical note path. Retain at most 30 distinct snapshots per note and bound the total cache to 32 MiB. Deduplicate unchanged contents without downgrading persisted history to pending. Record/deduplicate/prune atomically in one read-write transaction; preserve newest pending revisions preferentially. Surface quota/blocked/version-change failures without interrupting file persistence. Keep recently saved versions available as local history; acknowledge actual successful revision/content results even if newer input is pending. Opening a note with a distinct pending draft offers a preview and explicit restore or discard action. Never restore automatically. Before restoring an earlier snapshot, snapshot the currently displayed content. Do not restore over edits made while a recovery preview is open. Migrate snapshots after a confirmed rename. Discard clears recoverability of that draft without deleting the entire note history.

The existing single pending-save slot must become a per-note queue before split editing: pending contents, timers, in-flight operations, failures and deferred metadata synchronization are keyed by captured owning vault/path identity. Provide explicit per-note and all-note flush operations. Capture scope before asynchronous work and reject completions belonging to an obsolete scope.

## 2. Save failure handling

Expose persistent per-note failed-save state from the existing persistence flow. Allow retry, copying the latest unsaved Markdown, and saving a separate file through the existing native save dialog/command when supported. A success can clear only the matching failed revision, not a newer failure. Label successful file persistence as local save; Git synchronization remains a separate operation.

## 3. Rich find and replace

Find and replace within rich Markdown without switching the whole editor to raw mode. Reuse existing matching and safe-regex behavior and existing localized find-bar terminology. Highlight matches, navigate them, support replacement of the current/all matches and an optional fixed selection scope. Preserve unaffected inline styles, skip non-text structural tokens, and make replace-all a single undo operation. Keep raw/text-file find unchanged. Close or reset note-specific state when switching notes.

## 4. Source blocks

Edit Mermaid and HTML sources using the existing shadcn dialog/textarea and live previews. Math already has an inline source editor and retains its behavior. Provide apply/cancel; invalid Mermaid source stays in the draft with an inline error. Resolve the live block by id before applying and reject results when the source was changed or the block was removed. Keep HTML sandbox restrictions and Markdown serialization unchanged.

## 5. Paste adjustments

After a rich paste, offer a short-lived adjustment to plain text or Markdown interpretation, preserving the original replacement range and making the adjustment one undoable action. Invalidate the adjustment after a note switch or a conflicting document edit. Retain existing automatic remote-image localization and add explicit retry for failed remote references without replacing user changes made since the paste.

## 6. Outline organization

Extend the heading outline with whole-section movement, heading promotion/demotion, and expand/collapse-all. A section includes its descendant headings, non-heading blocks, and folded content until the next equal/higher heading. Keep H1 title policy intact. Use keyboard-accessible shadcn actions alongside pointer drag. Each operation is undoable and acts on current block identities.

## 7. Selected-text AI editing

Offer rewrite/shorten/expand/translate for an explicit rich-editor selection. Use the configured direct model bridge. Render original and generated text for review, then offer replace-selection or insert-below. Preserve original content until explicit apply; support cancel, stream failure, and one-step undo. Validate note identity and selected source before applying; intervening edits require a fresh request. Never send the entire vault automatically.

## 8. Two-note split

Allow two distinct open Markdown/text notes side by side, choosing a secondary note from existing tabs. Each pane owns its editor instance, mode, selection, and scroll position. Edits use the existing shared persistence flow. Keep only the focused pane registered for global save/find/format commands. Closing the split keeps both notes available in tabs. Do not allow the same note in both panes in this first version.

## 9. Focus and statistics

Add an editor-focused presentation that temporarily hides surrounding navigation/auxiliary panels and restores their prior state on exit. Show full-note and selected-text counts, distinguishing Han characters and other-language words without counting Markdown syntax as writing. Keep existing note-level word count metadata behavior unchanged.

## Verification

For each feature, observe a failing behavioral regression before production implementation, run targeted unit/component tests, then lint/typecheck/build. Add browser regressions for note save/recovery and rich find. Exercise primary mouse actions, relevant shortcuts, Chinese IME, rich/raw round trips, undo/redo, navigation during async work, and large mixed-content notes. Record baseline/final Codacy findings for all touched files and clearly record unavailable native or coverage checks.
