# Use The Rich Editor

Tolaria's rich editor gives you block-based editing while keeping the note as portable Markdown. Use these workflows to move quickly without losing access to the underlying file.

## Insert Common Blocks

Type `/` on an empty line to open the slash menu. Useful commands include:

- headings, lists, quotes, and dividers
- todo blocks
- code blocks
- tables
- the current date
- the current time

Use `Cmd+T` on macOS or `Ctrl+T` on Windows and Linux to toggle the current block between a paragraph and a todo.

## Select And Move Whole Blocks

Press `Esc` while editing to select the current block. While block selection is active:

- `Up` and `Down` move the selection.
- `Shift+Up` and `Shift+Down` extend it.
- `Enter` returns to text editing.
- `Cmd+Shift+Up` and `Cmd+Shift+Down` move selected blocks on macOS. Use `Ctrl+Shift+Up` and `Ctrl+Shift+Down` on Windows and Linux.
- Copy, cut, paste, and delete operate on the selected blocks.

Collapsed heading content travels with its heading when you copy, cut, delete, or move the selected section.

## Collapse Long Sections

Headings can hide the content below them until the next heading at the same or higher level. Use the disclosure control beside a heading, or select the heading block and press `Cmd+Enter` on macOS or `Ctrl+Enter` on Windows and Linux.

Collapsing a section changes only the editor presentation. Tolaria does not add private folding syntax to the Markdown file.

## Write Code

Create a code block from the slash menu, type a triple-backtick fence and press `Enter`, or use `Cmd+Shift+Backtick` on macOS and `Ctrl+Shift+Backtick` on Windows and Linux.

Choose the language from the code block control to enable syntax highlighting. Line numbers are presentation-only and are not written into the note.

## Add Callouts

Tolaria renders Obsidian-style callouts and GitHub alert syntax as editable blocks while preserving the Markdown:

```md
> [!NOTE] Local-first
> This note stays readable outside Tolaria.
```

Use `+` or `-` after the callout type to choose its initial fold state:

```md
> [!TIP]- Optional details
> This callout starts collapsed.
```

The callout body remains editable in rich mode. Change the callout type, title, or initial fold marker in raw mode.

## Highlight Text

Select text and use the formatting toolbar, or press `Cmd+Shift+M` on macOS and `Ctrl+Shift+M` on Windows and Linux. Tolaria saves highlights as `==highlighted text==`.

## Check The Markdown

Toggle raw mode with `Cmd+\` on macOS or `Ctrl+\` on Windows and Linux. Raw mode is useful for:

- checking the exact Markdown representation
- editing YAML frontmatter
- changing callout markers
- repairing unusual pasted content

Invalid YAML frontmatter is highlighted so you can find structural problems without guessing where parsing failed.

For web capture and file previews, continue with [Use Media Previews](/guides/use-media-previews). For longer notes, see [Use The Table Of Contents](/guides/use-table-of-contents).

## Find And Organize

`Cmd+F` or `Ctrl+F` opens find in the current rich editor. Case-sensitive and regular-expression searches work across styled text within a paragraph, while keeping separate paragraphs and table cells distinct. Use **In selection** to keep replacement inside the captured selection. Replacement is an undoable editing action. Raw mode and text files retain their CodeMirror find surface.

The outline offers section movement and heading promotion/demotion, plus collapse/expand all. Moving a section includes its content and nested subsections. The note's H1 title stays protected. You can drag a section or use its actions menu.

After pasting, a short-lived adjustment bar offers the preserved structure, plain text or Markdown interpretation. A conversion has its own undo step. Editing elsewhere or changing the note dismisses the adjustment. Failed remote images keep their original URLs and can be retried while that session is available.

## Review Source And AI Edits

Use **Edit source** on a Mermaid or HTML block to edit a draft and preview it. Apply updates the original block only if it has not changed; Cancel keeps the note as it was. Invalid Mermaid remains in the dialog for correction. Raw mode remains available for exact fenced-source editing.

Select editable text and choose **Edit selection with AI** for rewrite, shorten, expand or translation. Configure an AI model in settings first. Only the selected text and the requested action/language are sent, without the rest of the note or vault tools. Review or edit the generated Markdown, then explicitly replace the selection or insert below it. Changing the source invalidates the review. Cancel prevents a late reply from changing the note, although a native provider request may continue in the background.

## Compare And Focus

Open another note tab, then use **Open note beside** to show two distinct notes. Click a pane before using find, formatting or mode commands. Each pane retains its own editing mode and scroll position. **Close split** keeps both notes in the tab model.

**Enter focus mode** temporarily hides surrounding navigation and auxiliary panels. Exit with the same control or an unhandled Escape. Your panel settings and pane contents are retained. Each pane's footer shows full-note and selected-text statistics: non-whitespace grapheme characters, Han characters, and other-language words. Markdown formatting and frontmatter are excluded in source mode; the existing metadata word count is unchanged.

## Recover Local Work

**Local history** previews retained local revisions. Restoring first preserves your current buffer and refuses to proceed if it cannot retain that backup or the source changed. If a local file save fails, use retry, copy the unsaved Markdown, or save a recovery copy in the owning vault.

Local recovery is a bounded IndexedDB journal on this device. Storage can be unavailable, cleared or pruned; it is not a substitute for a filesystem or Git backup. **Saved locally** reports a successful file write, not a remote push.
