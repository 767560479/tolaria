import { expect, test, type Page } from '@playwright/test'
import path from 'node:path'
import { createFixtureVaultCopy, openFixtureVaultDesktopHarness, removeFixtureVaultCopy } from '../helpers/fixtureVault'

let vault: string
const shortcut = (key: string) => `${process.platform === 'darwin' ? 'Meta' : 'Control'}+${key}`
const noteFile = (name: string) => path.join(vault, 'note', name)
const lab = '---\nIs A: Note\n---\n\n# Workflow Lab\n\n## First section\n\nSelected words\n\nPrivate context must not be sent.\n\n## Second section\n\nOther paragraph.\n\n```mermaid\nflowchart LR\nA --> B\n```\n\n```html\n<div>Hello HTML</div>\n```\n'

test.use({ locale: 'en-US' })

async function readNote(page: Page, name: string): Promise<string> {
  const response = await page.request.get('/api/vault/content', { params: { path: noteFile(name) } })
  expect(response.ok()).toBe(true)
  return ((await response.json()) as { content: string }).content
}

async function openNote(page: Page, title: string): Promise<void> {
  await page.keyboard.press(shortcut('p'))
  const palette = page.getByTestId('quick-open-palette')
  await palette.getByPlaceholder('Search notes...').fill(title)
  await palette.getByText(title, { exact: true }).first().click()
  await expect(palette).toBeHidden()
  await expect(page.locator('.bn-editor').getByRole('heading', { name: title, exact: true })).toBeVisible({ timeout: 30_000 })
}

test.beforeEach(async ({ page }, info) => {
  info.setTimeout(90_000)
  vault = createFixtureVaultCopy()
  const response = await page.request.post('/api/vault/save', { data: { path: noteFile('workflow-lab.md'), content: lab } })
  expect(response.ok()).toBe(true)
  await page.setViewportSize({ width: 1600, height: 1000 })
  await openFixtureVaultDesktopHarness(page, vault, { isGitRepo: false, expectedReadyTitle: 'Notes' })
  const gitPrompt = page.getByRole('dialog', { name: 'Enable Git for this vault?' })
  await gitPrompt.getByRole('button', { name: 'Not now', exact: true }).click()
  await expect(gitPrompt).toBeHidden()
})
test.afterEach(() => removeFixtureVaultCopy(vault))

for (const width of [1920, 1280]) {
  test(`editor fills its allocated width through pane changes at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 1000 })
    const expectFilledPanes = async (count: number) => {
      const panes = page.locator('[data-editor-pane]:visible')
      await expect(panes).toHaveCount(count)
      await expect.poll(() => panes.evaluateAll(elements => elements.map(pane => {
        const bounds = pane.getBoundingClientRect()
        return Math.round(bounds.right - (pane.lastElementChild?.getBoundingClientRect().right ?? bounds.left))
      }))).toEqual(Array(count).fill(0))
    }

    await openNote(page, 'Note B')
    await expect(page.locator('.bn-editor')).toBeVisible({ timeout: 30_000 })
    await expectFilledPanes(1)
    await page.screenshot({ path: info.outputPath('single-pane.png') })
    await openNote(page, 'Note C')
    await page.getByRole('combobox', { name: 'Open note beside' }).click()
    await page.getByRole('option', { name: 'Note B', exact: true }).click()
    await expect(page.locator('.bn-editor')).toHaveCount(2)
    await expectFilledPanes(2)
    await expect(page.locator('.bn-editor h1')).toHaveCount(2)
    for (const heading of await page.locator('.bn-editor h1').all()) {
      await expect.poll(() => heading.evaluate(element => (
        element.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(element).lineHeight)
      ))).toBeLessThan(1.5)
    }
    await page.screenshot({ path: info.outputPath('split-panes.png') })
    await page.getByRole('button', { name: 'Enter focus mode' }).click()
    await expect(page.locator('.app__sidebar')).toBeHidden()
    await expectFilledPanes(2)
    await page.getByRole('button', { name: 'Exit focus mode' }).click()
    await expect(page.locator('.app__sidebar')).toBeVisible()
    await page.getByRole('button', { name: 'Close split' }).click()
    await expectFilledPanes(1)
  })
}

test('two panes retain independent modes and save their own buffers', async ({ page }, info) => {
  await openNote(page, 'Note B')
  await openNote(page, 'Note C')
  await page.getByRole('combobox', { name: 'Open note beside' }).click()
  await page.getByRole('option', { name: 'Note B', exact: true }).click()
  await expect(page.locator('.bn-editor')).toHaveCount(2)
  await expect(page.getByTestId('table-of-contents-panel')).toHaveCount(1)
  const paneB = page.locator('[data-editor-pane]').filter({ has: page.locator('.bn-editor h1').filter({ hasText: 'Note B' }) })
  const paneC = page.locator('[data-editor-pane]').filter({ has: page.locator('.bn-editor h1').filter({ hasText: 'Note C' }) })
  await paneB.locator('.bn-editor').click()
  await page.keyboard.press(shortcut('End')); await page.keyboard.type(' B-save-marker')
  await paneC.locator('.bn-editor').click()
  await page.keyboard.press(shortcut('End')); await page.keyboard.type(' C-save-marker')
  await page.keyboard.press(shortcut('s'))
  await expect.poll(() => readNote(page, 'note-b.md')).toContain('B-save-marker')
  await expect.poll(() => readNote(page, 'note-c.md')).toContain('C-save-marker')
  await page.keyboard.press(shortcut('\\'))
  await expect(page.getByTestId('raw-editor-codemirror')).toHaveCount(1)
  await expect(page.locator('.bn-editor:visible')).toHaveCount(1)
  const sidebarWasVisible = await page.locator('.app__sidebar').isVisible()
  await page.getByRole('button', { name: 'Enter focus mode' }).click()
  await expect(page.locator('.app__sidebar')).toBeHidden()
  await page.screenshot({ path: info.outputPath('split-focus.png') })
  await page.getByRole('button', { name: 'Exit focus mode' }).click()
  expect(await page.locator('.app__sidebar').isVisible()).toBe(sidebarWasVisible)
  await expect(page.getByTestId('raw-editor-codemirror')).toHaveCount(1)
  await page.getByRole('button', { name: 'Close split' }).click()
  await expect(page.getByTestId('raw-editor-codemirror')).toHaveCount(1)
})

test('source dialogs validate Mermaid and retain HTML sandboxing', async ({ page }, info) => {
  await openNote(page, 'Workflow Lab')
  await page.getByRole('button', { name: 'Edit source', exact: true }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox', { name: 'Source', exact: true }).fill('not a diagram')
  await dialog.getByRole('button', { name: 'Apply changes' }).click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('textbox', { name: 'Source', exact: true }).fill('flowchart LR\nA --> Changed')
  await expect(dialog.getByRole('button', { name: 'Apply changes' })).toBeEnabled()
  await page.screenshot({ path: info.outputPath('source-dialog.png') })
  await dialog.getByRole('button', { name: 'Apply changes' }).click()
  await expect.poll(() => readNote(page, 'workflow-lab.md')).toContain('A --> Changed')
  await page.getByRole('button', { name: 'Edit source', exact: true }).last().click()
  await dialog.getByRole('textbox', { name: 'Source', exact: true }).fill('<div>Updated HTML</div>')
  const frame = dialog.locator('iframe').first()
  await expect(frame).toBeVisible()
  expect((await frame.getAttribute('sandbox'))?.split(' ')).not.toContain('allow-scripts')
  await dialog.getByRole('button', { name: 'Apply changes' }).click()
  await expect.poll(() => readNote(page, 'workflow-lab.md')).toContain('Updated HTML')
})

test('opening H3 section actions keeps the desktop tabs and outline still until a command is chosen', async ({ page }) => {
  // The browser harness installs its desktop bridge after the startup titlebar check.
  await page.evaluate(() => document.body.classList.add('custom-window-chrome'))
  const content = lab + '\n### First detail\n\nOne\n\n### Second detail\n\nTwo\n'
  const response = await page.request.post('/api/vault/save', { data: { path: noteFile('workflow-lab.md'), content } })
  expect(response.ok()).toBe(true)
  await openNote(page, 'Workflow Lab')
  const outline = page.getByTestId('table-of-contents-panel')
  const tabs = page.getByTestId('editor-tab-bar')
  const actions = outline.getByRole('button', { name: 'Section actions' }).last()
  const headings = page.locator('.bn-editor h3')
  await expect(outline.getByRole('button', { name: 'Second detail' })).toBeVisible()
  await actions.hover()
  const before = [await tabs.boundingBox(), await outline.boundingBox()]
  await page.mouse.down()
  const moveUp = page.getByRole('menuitem', { name: 'Move section up' })
  await expect(moveUp).toBeInViewport()
  const during = [await tabs.boundingBox(), await outline.boundingBox()]
  await page.mouse.up()
  expect(during).toEqual(before)
  await expect(headings).toHaveText(['First detail', 'Second detail'])
  await expect(moveUp).toBeInViewport()
  await moveUp.click()
  await expect(headings).toHaveText(['Second detail', 'First detail'])
})

test('outline section handles support pointer dragging', async ({ page }) => {
  await openNote(page, 'Workflow Lab')
  const outline = page.getByTestId('table-of-contents-panel')
  const drag = outline.getByRole('button', { name: 'Drag section', exact: true }).first()
  const drop = outline.getByRole('button', { name: 'Second section', exact: true })
  const start = await drag.boundingBox(); const end = await drop.boundingBox()
  if (!start || !end) throw new Error('Outline drag targets are not laid out')
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2)
  await page.mouse.down()
  await page.mouse.move(start.x + start.width / 2 + 8, start.y + start.height / 2 + 8, { steps: 3 })
  await page.mouse.move(end.x + end.width / 2, end.y + end.height - 1, { steps: 12 })
  await page.mouse.up()
  await expect.poll(async () => {
    const text = await readNote(page, 'workflow-lab.md')
    return text.indexOf('## Second section') < text.indexOf('## First section')
  }).toBe(true)
})

test('paste adjustments preserve surrounding content and undo in one step', async ({ page, context }) => {
  await openNote(page, 'Workflow Lab')
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  // The editor center can land on a non-editable Mermaid or HTML preview.
  await page.locator('.bn-editor').getByText('Other paragraph.', { exact: true }).click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.evaluate(async () => {
    await navigator.clipboard.write([new ClipboardItem({
      'text/plain': new Blob(['**Paste marker**'], { type: 'text/plain' }),
      'text/html': new Blob(['<p><strong>Paste marker</strong></p>'], { type: 'text/html' }),
    })])
  })
  await page.keyboard.press(shortcut('v'))
  const editor = page.locator('.bn-editor')
  await expect(editor.locator('strong').filter({ hasText: 'Paste marker' })).toHaveCount(1)
  await page.getByRole('toolbar', { name: 'Adjust paste', exact: true }).getByRole('button', { name: 'Plain text', exact: true }).click()
  await expect(editor.getByText('**Paste marker**', { exact: true })).toBeVisible()
  await expect(editor.locator('strong').filter({ hasText: 'Paste marker' })).toHaveCount(0)
  await editor.focus()
  await page.keyboard.press(shortcut('z'))
  await expect(editor.locator('strong').filter({ hasText: 'Paste marker' })).toHaveCount(1)
  await expect.poll(() => readNote(page, 'workflow-lab.md')).toContain('**Paste marker**')
  expect(await readNote(page, 'workflow-lab.md')).toContain('Private context must not be sent.')
})

test('failed local saves expose recoverable IndexedDB history and retry', async ({ page }) => {
  await openNote(page, 'Note B')
  await page.route('**/api/vault/save', route => route.fulfill({ status: 500, json: { error: 'simulated local write failure' } }))
  await page.locator('.bn-editor').click(); await page.keyboard.press(shortcut('End')); await page.keyboard.type(' Recovery-marker')
  await expect(page.getByText('Local save failed. Your latest edits remain pending.', { exact: true })).toBeVisible({ timeout: 15_000 })
  await page.getByRole('button', { name: 'Local history', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Preview', exact: true }).first().click()
  await expect(dialog.getByRole('textbox', { name: 'Preview', exact: true })).toHaveValue(/Recovery-marker/)
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.unroute('**/api/vault/save')
  await page.getByRole('button', { name: 'Retry save', exact: true }).click()
  await expect.poll(() => readNote(page, 'note-b.md')).toContain('Recovery-marker')
  await expect(page.getByText('Local save failed. Your latest edits remain pending.', { exact: true })).toHaveCount(0)
})

test('AI review sends only explicit selected text and applies on request', async ({ page }) => {
  await openNote(page, 'Workflow Lab')
  await page.evaluate(() => {
    const runtime = window as unknown as { __mockHandlers: Record<string, (args?: Record<string, unknown>) => unknown>; __TAURI_INTERNALS__: { invoke: (command: string, args?: Record<string, unknown>) => Promise<unknown>; transformCallback: () => number; unregisterCallback: () => void }; __editorSelectionRequests?: Array<Record<string, unknown>> }
    const invoke = runtime.__TAURI_INTERNALS__.invoke
    runtime.__TAURI_INTERNALS__.invoke = async (command, args) => {
      if (command === 'get_settings') return { ...await invoke(command, args) as object, ai_features_enabled: true, ai_model_providers: [{ id: 'qa', name: 'QA', kind: 'ollama', models: [{ id: 'qa-model', capabilities: {} }] }] }
      if (command === 'stream_ai_model') { runtime.__editorSelectionRequests = [args?.request as Record<string, unknown>]; return 'Generated selection' }
      return invoke(command, args)
    }
    runtime.__TAURI_INTERNALS__.transformCallback = () => 1
    runtime.__TAURI_INTERNALS__.unregisterCallback = () => {}
    runtime.__mockHandlers['plugin:event|listen'] = () => 1
    runtime.__mockHandlers['plugin:event|unlisten'] = () => null
  })
  await page.locator('.bn-editor').getByText('Selected words', { exact: true }).click({ clickCount: 3 })
  await page.getByRole('button', { name: 'Edit selection with AI', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Rewrite', exact: true }).click()
  await expect(dialog.getByRole('textbox', { name: 'Edited Markdown', exact: true })).toHaveValue('Generated selection')
  const requests = await page.evaluate(() => (window as unknown as { __editorSelectionRequests: Array<Record<string, unknown>> }).__editorSelectionRequests)
  expect(String(requests[0].message).trim()).toBe('Selected words')
  expect(requests[0].vault_path).toBeNull(); expect(requests[0].vault_paths).toBeNull()
  expect(await readNote(page, 'workflow-lab.md')).toContain('Selected words')
  await dialog.getByRole('button', { name: 'Replace selection', exact: true }).click()
  await expect.poll(() => readNote(page, 'workflow-lab.md')).toContain('Generated selection')
  expect(await readNote(page, 'workflow-lab.md')).toContain('Private context must not be sent.')
})
