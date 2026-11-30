import { expect, test, type Page } from '@playwright/test'
import {
  createFixtureVaultCopy,
  openFixtureVaultDesktopHarness,
  removeFixtureVaultCopy,
} from '../helpers/fixtureVault'

const FIND_SHORTCUT = process.platform === 'darwin' ? 'Meta+F' : 'Control+F'

let tempVaultDir: string

async function getRawEditorDoc(page: Page): Promise<string> {
  return page.evaluate(() => {
    const host = document.querySelector('[data-testid="raw-editor-codemirror"]') as (HTMLElement & {
      __cmView?: { state: { doc: { toString(): string } } }
    }) | null
    if (!host?.__cmView) {
      throw new Error('Raw editor CodeMirror view is not mounted')
    }
    return host.__cmView.state.doc.toString()
  })
}

async function openNoteB(page: Page): Promise<void> {
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+P' : 'Control+P')
  const palette = page.getByTestId('quick-open-palette')
  await palette.getByPlaceholder('Search notes...').fill('Note B')
  await palette.getByText('Note B', { exact: true }).first().click()
  await expect(palette).toBeHidden()
}

test.describe('editor find and replace', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    testInfo.setTimeout(60_000)
    tempVaultDir = createFixtureVaultCopy()
    await openFixtureVaultDesktopHarness(page, tempVaultDir, { expectedReadyTitle: 'Notes' })
    await page.setViewportSize({ width: 1600, height: 900 })
  })

  test.afterEach(() => {
    removeFixtureVaultCopy(tempVaultDir)
  })

  test('Cmd+F opens current-note find and supports regex replacement @smoke', async ({ page }) => {
    await openNoteB(page)
    await page.locator('.bn-editor').click()

    await page.keyboard.press(FIND_SHORTCUT)

    await expect(page.getByTestId('raw-editor-codemirror')).toHaveCount(0)
    const findBar = page.getByRole('search')
    await expect(findBar.getByRole('textbox', { name: 'Find', exact: true })).toBeFocused()

    await page.getByRole('button', { name: 'Show replace' }).click()
    await page.getByRole('button', { name: 'Use regular expression' }).click()
    const findInput = findBar.getByRole('textbox', { name: 'Find', exact: true })
    await findInput.pressSequentially('Note ([BC])')
    await expect(findInput).toBeFocused()
    await expect(findInput).toHaveValue('Note ([BC])')
    await expect(findBar.getByRole('status')).toContainText('1 / 2')

    await findBar.getByRole('textbox', { name: 'Replace', exact: true }).fill('Entry $1')
    await page.getByRole('button', { name: 'Replace', exact: true }).click()

    await expect(page.locator('.bn-editor')).toContainText('Entry B')

    await page.keyboard.press('Escape')
    await expect(findBar).toHaveCount(0)
    await expect(page.locator('.bn-editor')).toBeFocused()
  })

  test('raw mode retains its CodeMirror find and replace surface', async ({ page }) => {
    await openNoteB(page)
    await page.locator('.bn-editor').click()
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+\\' : 'Control+\\')
    await expect(page.getByTestId('raw-editor-codemirror')).toBeVisible()
    await page.keyboard.press(FIND_SHORTCUT)
    const input = page.getByTestId('raw-editor-find-input')
    await expect(input).toBeFocused()
    await input.fill('Note B')
    await expect(page.getByTestId('raw-editor-find-count')).toContainText('1 / 2')
    await page.getByRole('button', { name: 'Show replace' }).click()
    await page.getByTestId('raw-editor-replace-input').fill('Raw entry')
    await page.getByRole('button', { name: 'Replace', exact: true }).click()
    await expect.poll(() => getRawEditorDoc(page)).toContain('Raw entry')
  })
})
