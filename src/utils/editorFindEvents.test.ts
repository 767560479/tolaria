import { afterEach, expect, it, vi } from 'vitest'
import { EDITOR_FIND_AVAILABILITY_EVENT, readEditorFindAvailability, syncEditorFindAvailability } from './editorFindEvents'
afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks() })
it('recomputes availability from whichever pane or find bar actually owns focus', () => {
  const host = document.createElement('div')
  host.dataset.editorFindScope = 'true'
  const input = document.createElement('input'); host.append(input); document.body.append(host)
  const enabled: Array<boolean | null> = []
  const listen = (event: Event) => enabled.push(readEditorFindAvailability(event))
  window.addEventListener(EDITOR_FIND_AVAILABILITY_EVENT, listen)
  input.focus(); syncEditorFindAvailability()
  // This is the deferred blur/unmount callback of the old pane. It must not
  // disable find while focus already belongs to another registered scope.
  syncEditorFindAvailability()
  input.blur(); syncEditorFindAvailability()
  window.removeEventListener(EDITOR_FIND_AVAILABILITY_EVENT, listen)
  expect(enabled).toEqual([true, true, false])
})
