const EDITING_SURFACE_SELECTOR = '[data-testid="sheet-editor"], .tldraw-whiteboard'

export function isEditingSurfaceFocused(): boolean {
  const active = document.activeElement
  return active instanceof HTMLElement && active.closest(EDITING_SURFACE_SELECTOR) !== null
}
