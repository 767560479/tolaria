import { expect, test } from '@playwright/test'
import path from 'node:path'
import { createFixtureVaultCopy, openFixtureVaultDesktopHarness, removeFixtureVaultCopy } from '../helpers/fixtureVault'

let vault: string
const shortcut = (key: string) => `${process.platform === 'darwin' ? 'Meta' : 'Control'}+${key}`

test.use({ locale: 'en-US', viewport: { width: 1280, height: 800 } })
test.setTimeout(90_000)
test.beforeEach(async ({ page }) => {
  vault = createFixtureVaultCopy()
  await openFixtureVaultDesktopHarness(page, vault, { expectedReadyTitle: 'Projects' })
  await expect(page.getByTestId('editor-header')).toBeVisible({ timeout: 60_000 })
})
test.afterEach(() => removeFixtureVaultCopy(vault))

test('collapse releases both left panes and keeps mouse and keyboard navigation available', async ({ page }, testInfo) => {
  const sidebar = page.locator('.app__sidebar')
  const list = page.locator('.app__note-list')
  const editor = page.locator('.app__editor')
  const expand = page.getByRole('button', { name: 'Expand sidebar', exact: true })

  await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click()
  await expect(sidebar).toHaveCount(0)
  await expect(list).toHaveCount(0)
  await expect.poll(async () => (await editor.boundingBox())?.x).toBe(0)
  await expect(editor).toHaveCSS('width', '1280px')
  await expect(expand).toHaveCount(1)
  await page.screenshot({ path: testInfo.outputPath('collapsed-empty.png') })

  await expand.click()
  await expect(sidebar).toBeVisible()
  await expect(list).toHaveCount(0)
  await page.getByTestId('status-pulse').click()
  await expect(page.getByTestId('pulse-header')).toBeVisible()
  await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click()
  await expect(list).toHaveCount(0)
  await page.getByTestId('status-pulse').click()
  await expect(page.getByTestId('pulse-header')).toBeVisible()
  await expect(sidebar).toHaveCount(0)

  await page.keyboard.press(shortcut('1'))
  await expect(list).toHaveCount(0)
  await expect(sidebar).toHaveCount(0)
  await page.keyboard.press(shortcut('2'))
  await expect(list).toBeVisible()
  await expect(sidebar).toHaveCount(0)
  await expand.click()
  await expect(sidebar).toBeVisible()
  await expect(page.getByTestId('pulse-header')).toBeVisible()

  await page.setViewportSize({ width: 800, height: 600 })
  await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click()
  await expect(editor).toHaveCSS('width', '800px')
  await expand.focus()
  await page.keyboard.press('Enter')
  await expect(sidebar).toBeVisible()
})

test('a separate note window can restore its sidebar with the mouse', async ({ page }) => {
  const query = new URLSearchParams({ window: 'note', vault, path: path.join(vault, 'project', 'alpha-project.md'), title: 'Alpha Project' })
  await page.goto(`/?${query}`)
  await expect(page.getByTestId('editor-tab-bar')).toBeVisible()
  await expect(page.locator('.app__sidebar')).toHaveCount(0)
  await expect(page.locator('.app__note-list')).toHaveCount(0)
  await page.keyboard.press(shortcut('3'))
  await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click()
  await expect(page.locator('.app__sidebar')).toHaveCount(0)
  await expect(page.locator('.app__note-list')).toHaveCount(0)
  await page.getByRole('button', { name: 'Expand sidebar', exact: true }).click()
  await expect(page.locator('.app__sidebar')).toBeVisible()
})
