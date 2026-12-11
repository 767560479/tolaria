import { expect, test, type Page } from '@playwright/test'
import path from 'node:path'
import { createFixtureVaultCopy, openFixtureVaultDesktopHarness, removeFixtureVaultCopy } from '../helpers/fixtureVault'

let vault: string
const shortcut = (key: string) => `${process.platform === 'darwin' ? 'Meta' : 'Control'}+${key}`
const source = '---\r\nIs A: Note\r\n---\r\n\r\n# Source Integrity\r\n\r\nOriginal &amp; unchanged.\r\n\r\n* Keep this bullet\r\n\r\n~~~text\r\n[[literal]]\r\n~~~\r\n'

async function readNote(page: Page): Promise<string> {
  const response = await page.request.get('/api/vault/content', {
    params: { path: path.join(vault, 'note', 'source-integrity.md') },
  })
  expect(response.ok()).toBe(true)
  return (await response.json()).content
}

async function openNote(page: Page, title: string) {
  await page.keyboard.press(shortcut('p'))
  const palette = page.getByTestId('quick-open-palette')
  await palette.getByPlaceholder('Search notes...').fill(title)
  await palette.getByText(title, { exact: true }).first().click()
  await expect(page.locator('.bn-editor h1').getByText(title, { exact: true })).toBeVisible({ timeout: 30_000 })
}

test.use({ locale: 'en-US' })
test.beforeEach(async ({ page }) => {
  vault = createFixtureVaultCopy()
  const response = await page.request.post('/api/vault/save', {
    data: { path: path.join(vault, 'note', 'source-integrity.md'), content: source },
  })
  expect(response.ok()).toBe(true)
  await page.setViewportSize({ width: 1280, height: 900 })
  await openFixtureVaultDesktopHarness(page, vault, { isGitRepo: false, expectedReadyTitle: 'Notes' })
  await page.getByRole('dialog', { name: 'Enable Git for this vault?' })
    .getByRole('button', { name: 'Not now', exact: true }).click()
})
test.afterEach(() => removeFixtureVaultCopy(vault))

test('rich and raw edits preserve untouched Markdown on disk', async ({ page }) => {
  await openNote(page, 'Source Integrity')
  const paragraph = page.locator('.bn-editor p').filter({ hasText: 'Original & unchanged.' })
  await paragraph.click()
  await page.keyboard.press('Home')
  await page.keyboard.type('Edited ')
  await page.keyboard.press(shortcut('s'))
  const richSaved = source.replace('Original &amp;', 'Edited Original &amp;')
  await expect.poll(() => readNote(page)).toBe(richSaved)

  await page.keyboard.press(shortcut('\\'))
  const raw = page.getByTestId('raw-editor-codemirror').locator('.cm-content')
  await raw.click()
  await page.keyboard.press(shortcut('End'))
  await page.keyboard.type('Raw ending')
  await page.keyboard.press(shortcut('s'))
  await expect.poll(() => readNote(page)).toBe(`${richSaved}Raw ending`)
})

test('Enter on the delete dialog cancel button keeps the note', async ({ page }) => {
  await openNote(page, 'Source Integrity')
  await page.getByRole('button', { name: 'More note actions' }).click()
  await page.getByRole('menuitem', { name: 'Delete this note' }).click()
  const dialog = page.getByTestId('confirm-delete-dialog')
  await expect(dialog).toBeVisible()
  await expect(page.getByTestId('confirm-delete-btn')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  expect(await readNote(page)).toBe(source)
  await expect(page.locator('.bn-editor h1').getByText('Source Integrity', { exact: true })).toBeVisible()
})
