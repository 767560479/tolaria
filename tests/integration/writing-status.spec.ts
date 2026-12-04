import { expect, test, type Page } from '@playwright/test'
import path from 'node:path'
import { createFixtureVaultCopy, openFixtureVaultDesktopHarness, removeFixtureVaultCopy } from '../helpers/fixtureVault'

let vault: string
const shortcut = (key: string) => `${process.platform === 'darwin' ? 'Meta' : 'Control'}+${key}`

async function openNote(page: Page, title: string) {
  await page.keyboard.press(shortcut('p'))
  const palette = page.getByTestId('quick-open-palette')
  await palette.getByPlaceholder('Search notes...').fill(title)
  await palette.getByText(title, { exact: true }).first().click()
  await expect(page.locator('.bn-editor h1').getByText(title, { exact: true })).toBeVisible()
}

test.use({ locale: 'en-US' })
test.setTimeout(90_000)
test.beforeEach(async ({ page }) => {
  vault = createFixtureVaultCopy()
  for (const [name, content] of [
    ['stats-a.md', '---\nIs A: Note\n---\n\n# Stats A\n\n你好 alpha beta\n'],
    ['stats-b.md', '---\nIs A: Note\n---\n\n# Stats B\n\none two three four five\n'],
  ]) {
    const response = await page.request.post('/api/vault/save', { data: { path: path.join(vault, 'note', name), content } })
    expect(response.ok()).toBe(true)
  }
  await page.setViewportSize({ width: 1280, height: 900 })
  await openFixtureVaultDesktopHarness(page, vault, { isGitRepo: false, expectedReadyTitle: 'Notes' })
  const prompt = page.getByRole('dialog', { name: 'Enable Git for this vault?' })
  await prompt.getByRole('button', { name: 'Not now', exact: true }).click()
})
test.afterEach(() => removeFixtureVaultCopy(vault))

test('writing statistics share the footer and follow mouse focus and raw selection', async ({ page }, testInfo) => {
  const footer = page.getByTestId('status-bar')
  const trigger = footer.getByRole('button', { name: 'Writing statistics' })
  await openNote(page, 'Stats A')
  await expect(trigger).toHaveText('6 words')
  await expect(trigger).toHaveAccessibleDescription('6 words')
  await expect(page.locator('[data-editor-pane]').getByText(/^Note:.*characters/)).toHaveCount(0)
  await expect.poll(() => footer.evaluate(element => element.clientHeight)).toBeLessThanOrEqual(30)
  await trigger.click()
  const popover = page.getByRole('dialog', { name: 'Writing statistics' })
  await expect(popover).toContainText('2 Han · 4 words')
  await page.screenshot({ path: testInfo.outputPath('statistics-details.png') })
  await page.keyboard.press('Escape')

  await openNote(page, 'Stats B')
  await expect(trigger).toHaveText('7 words')
  await page.getByRole('combobox', { name: 'Open note beside' }).click()
  await page.getByRole('option', { name: 'Stats A', exact: true }).click()
  const paneA = page.locator('[data-editor-pane]').filter({ has: page.locator('.bn-editor h1').filter({ hasText: 'Stats A' }) })
  const paneB = page.locator('[data-editor-pane]').filter({ has: page.locator('.bn-editor h1').filter({ hasText: 'Stats B' }) })
  await paneA.locator('.bn-editor p').filter({ hasText: '你好 alpha beta' }).click({ clickCount: 3 })
  await expect(trigger).toHaveText('4 / 6 words')
  await paneB.locator('.bn-editor p').filter({ hasText: 'one two three four five' }).click()
  await expect(trigger).toHaveText('7 words')
  await expect(page.getByRole('button', { name: 'Writing statistics' })).toHaveCount(1)

  await page.keyboard.press(shortcut('\\'))
  const raw = page.getByTestId('raw-editor-codemirror').locator('.cm-content')
  await raw.click()
  await page.keyboard.press(shortcut('a'))
  await expect(trigger).toHaveText('7 / 7 words')
  await trigger.focus()
  await page.keyboard.press('Enter')
  await expect(popover).toBeVisible()
  await expect(popover).toContainText('Selection:')
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await page.setViewportSize({ width: 800, height: 900 })
  const bounds = await trigger.boundingBox()
  if (!bounds) throw new Error('Writing statistics must remain visible in a narrow window')
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(800)
  await page.screenshot({ path: testInfo.outputPath('statistics-narrow.png') })
})
