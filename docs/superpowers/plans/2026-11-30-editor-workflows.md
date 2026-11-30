# Editor Workflow Improvements Implementation Plan

> **For agentic workers:** Use superpowers:subagent-driven-development or superpowers:executing-plans task by task. No commits or pushes are authorized while the approved CodeScene exception remains active.

**Goal:** Complete the approved recovery, editing, organization, AI, split-view, and focused-writing improvements.

**Architecture:** Keep the existing file-persistence and Markdown conversion paths. Add bounded local recovery storage and small editor controllers that validate current note/block/selection identities before mutation.

**Tech Stack:** React 19, TypeScript, BlockNote 0.46.2, CodeMirror 6, IndexedDB, shadcn/ui, Vitest, Playwright. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-11-30-editor-workflows-design.md`

## Global Constraints

- User-approved CodeScene waiver: local implementation and testing only; no commit or push until checks are restored and pass.
- Codacy before/after checks remain mandatory; fail closed on unavailable configured scanners.
- Add no dependencies, suppressions, `as any`, or unrelated refactoring.
- Reuse shadcn/ui and project locale/telemetry facilities.
- Preserve the authoritative Markdown file, frontmatter, safe HTML sandbox, existing editor behaviors, and unrelated user data.
- Leave demo vault fixtures clean.

## Task 1: Recovery and save status

**Files:** Create `src/lib/editorRecoveryStore.ts`, `src/lib/editorRecoveryStore.test.ts`, `src/components/EditorRecoveryPanel.tsx`, `src/components/EditorRecoveryPanel.test.tsx`; modify the existing `src/hooks/useEditorSave.ts` and `src/components/Editor.tsx` through small integration points.

**Interfaces:** A recovery snapshot contains `{ id, vault, path, content, savedAt, persisted }`. Store operations record, list, acknowledge matching persisted content, and discard a pending draft. UI receives active path/content/vault and the existing content-change/save callbacks.

- [ ] Test deduplication, retention, quota failure, path isolation, matching-content acknowledgement, stale restore rejection, and preserving current content before restore.
- [ ] Run the targeted new tests and verify the expected failure.
- [ ] Implement IndexedDB persistence through an injectable storage boundary; do not persist full note text in settings or analytics.
- [ ] Record edited snapshots before disk-save attempts and acknowledge only successful matching revisions.
- [ ] Add preview/restore/discard/history and persistent save-error retry/copy/alternative-save controls, with actual disabled/error states.
- [ ] Run new and existing save-flow tests. Record results without committing.

## Task 2: Rich find and replace

**Files:** Create `src/components/richEditorFind.ts`, `src/components/richEditorFind.test.ts`, `src/components/RichEditorFindBar.tsx`, `src/components/RichEditorFindBar.test.tsx`; modify `src/components/Editor.tsx`, `src/components/editor-content/EditorContentLayout.tsx`; update relevant existing editor-find tests.

**Interfaces:** Build a text-to-ProseMirror position map per text block; use `findEditorMatches` for matching. Replacements use one transaction, ordered from last match to first, preserving marks outside the changed spans. A find request is the existing `{ id, path, replace }` object.

```ts
expect(findRichEditorMatches(doc, 'hello', { caseSensitive: false, regex: false }).matches).toHaveLength(2)
```

- [ ] Write failing tests for formatted spans, regex groups, fixed-selection scope, one-transaction replacement, and note changes.
- [ ] Implement match mapping/decorations and the shadcn find bar, reusing existing localized labels.
- [ ] Route rich requests to this bar; preserve raw/text-file find and reject binary files.
- [ ] Verify current/all replacement, navigation, Escape, IME, and undo.

## Task 3: Source-block dialogs

**Files:** Create source-editor dialog/component tests; modify `src/components/MermaidDiagram.tsx`, `src/components/HtmlBlock.tsx`, and the narrow Mermaid render integration in `src/components/editorSchema.tsx`.

- [ ] Write failing tests for edit/apply/cancel, invalid Mermaid, stale block/source, and sandboxed HTML preview.
- [ ] Reuse the existing `MathBlockEditor` approach and shadcn dialog/textarea for draft sources.
- [ ] Keep draft edits outside the persisted block until apply; resolve a live matching block before mutation.
- [ ] Verify Markdown round trips with existing Mermaid/HTML schema tests and browser interaction.

## Task 4: Paste adjustment and image retry

**Files:** Add a focused paste-adjustment controller and tests; integrate into `src/components/richEditorPaste.ts` and `src/components/SingleEditorView.tsx` without duplicating the importer.

- [ ] Write failing tests for conversion at the original paste range, one-step undo, note-switch/conflicting-edit invalidation, and failed-image retry.
- [ ] Offer plain-text/Markdown adjustment after paste; retain default structure-preserving paste.
- [ ] Retry unresolved remote references through the existing importer and live identity guards.
- [ ] Run existing rich paste, plain-text paste, remote-image, table-paste, and raw-paste regressions.

## Task 5: Outline organization

**Files:** Add section-operation helpers/tests; extend `src/components/TableOfContentsPanel.tsx` and existing collapsed-section helpers only as needed.

- [ ] Test section ranges with nested/folded headings, images/tables, first/last boundaries, and H1 restrictions.
- [ ] Implement accessible move and heading-level controls plus pointer section dragging.
- [ ] Perform each move in a single editor transaction and resolve live heading ids.
- [ ] Verify navigation and all existing table-of-contents/block-reorder tests.

## Task 6: Selected-text AI editing

**Files:** Add a selection-AI controller/dialog and tests; integrate through the existing `tolariaEditorFormatting.tsx` and direct model request helpers.

- [ ] Test explicit selection scope, request cancellation/failure, stale source/note, replace versus insert, and single-step undo.
- [ ] Reuse configured provider authentication and model selection; add no independent network/provider path.
- [ ] Expose four writing actions and a before/after preview with explicit application controls.
- [ ] Ensure analytics carry only action/outcome metadata.

## Task 7: Split editing

**Files:** Add a small split-pane wrapper and tests around the current editor orchestration; keep secondary state independent.

- [ ] Test selection of a distinct tab, independent pane content/mode, secondary saves, focus-dependent commands, and closing a tab/pane.
- [ ] Add an accessible secondary-note chooser using existing tabs and shadcn components.
- [ ] Register global editor command refs only for the focused pane and flush pending content before focus transfers.
- [ ] Verify rich/raw mode, main/secondary save, tab switching, and keyboard behavior.

## Task 8: Focus and writing statistics

**Files:** Add text-statistics helpers/tests and an editor status/focus control; reuse existing app presentation state.

- [ ] Test Han characters, Latin words, punctuation, whitespace, emoji, mixed text, and selected ranges.
- [ ] Hide and restore surrounding panels without changing persistent layout settings.
- [ ] Add selected/full-note statistics without changing existing word-count metadata semantics.

## Task 9: Integration and verification

**Files:** All supported `src/lib/locales/*.json`; new ADRs for storage/split changes; `docs/ARCHITECTURE.md`, `docs/ABSTRACTIONS.md`, and relevant site guides.

- [ ] Add/translate every new visible string and run `pnpm l10n:translate`, then `pnpm l10n:validate`.
- [ ] Record each feature's privacy-preserving PostHog events and implementation details.
- [ ] Run focused regressions, lint, TypeScript, build, frontend coverage, and relevant Playwright regressions.
- [ ] Re-scan every touched/new code file with all configured Codacy tools, compare per-file baseline, and resolve all new findings.
- [ ] Exercise native Windows UI when the native build is available; record limitations precisely.
- [ ] Inspect final diff and demo-vault status. Keep the entire change uncommitted and unpushed pending restored CodeScene checks.
