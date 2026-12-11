import { markdownToHTML } from "@blocknote/core";
import { isSafeTableSpan as isSafeTableSpanNumber } from "./blockNoteTableCardinality";

// BlockNote sizes arrays from pasted table spans, so a fractional, negative
// or huge colspan/rowspan throws "Invalid array length" mid-paste (TOL-452).
// BlockNote materializes one empty cell per spanned column, so both paste and
// serialization use the same bound before it can allocate an unsafe array.
const TABLE_SPAN_ATTRIBUTES = ["colspan", "rowspan"] as const;
const TABLE_SPAN_SIGNAL_RE = /\b(?:col|row)span\b/iu;
const guardedEditors = new WeakSet<object>();
type ClipboardPaste = (markup: string, raw?: boolean) => void;

interface TablePasteEditor {
	pasteHTML: ClipboardPaste;
	pasteMarkdown: (markdown: string) => void;
}

function isSafeTableSpan(value: string): boolean {
	return isSafeTableSpanNumber(Number(value.trim()));
}

function sanitizeCellSpans(cell: Element): boolean {
	let changed = false;
	for (const attribute of TABLE_SPAN_ATTRIBUTES) {
		const value = cell.getAttribute(attribute);
		if (value === null || isSafeTableSpan(value)) continue;
		cell.removeAttribute(attribute);
		changed = true;
	}
	return changed;
}

export function sanitizePastedTableSpans(markup: string): string {
	if (!TABLE_SPAN_SIGNAL_RE.test(markup)) return markup;

	const parsed = new DOMParser().parseFromString(markup, "text/html");
	let changed = false;
	for (const cell of Array.from(parsed.querySelectorAll("td, th"))) {
		changed = sanitizeCellSpans(cell) || changed;
	}
	return changed ? parsed.body.innerHTML : markup;
}

function isSafeTablePasteEditor(editor: unknown): editor is TablePasteEditor {
	if (typeof editor !== "object" || editor === null) return false;
	return (
		"pasteHTML" in editor && typeof editor.pasteHTML === "function" &&
		"pasteMarkdown" in editor && typeof editor.pasteMarkdown === "function"
	);
}

export function installRichEditorSafeTablePaste(editor: unknown): void {
	if (!isSafeTablePasteEditor(editor) || guardedEditors.has(editor)) return;
	guardedEditors.add(editor);

	const pasteMarkup = editor.pasteHTML.bind(editor);
	const guardedPaste: ClipboardPaste = (markup, raw = false) => {
		pasteMarkup(sanitizePastedTableSpans(markup), raw);
	};
	editor.pasteHTML = guardedPaste;
	// BlockNote's own pasteMarkdown converts to markup and pastes it internally,
	// bypassing the editor method above, so route it through the guard.
	editor.pasteMarkdown = (markdown: string) => {
		guardedPaste(markdownToHTML(markdown));
	};
}
