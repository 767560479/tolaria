import { expect, test, type Locator } from '@playwright/test'
import path from 'node:path'
import { createFixtureVaultCopy, openFixtureVaultDesktopHarness, removeFixtureVaultCopy } from '../helpers/fixtureVault'

let vault: string
const shortcut = (key: string) => `${process.platform === 'darwin' ? 'Meta' : 'Control'}+${key}`

async function geometry(target: Locator) {
  return target.evaluate(element => {
    const bounds = element.getBoundingClientRect()
    const scrollArea = element.closest('.editor-scroll-area')
    return { left: bounds.left, top: bounds.top, width: bounds.width, scrollTop: scrollArea?.scrollTop ?? 0 }
  })
}

test.use({ locale: 'en-US' })
test.afterEach(() => removeFixtureVaultCopy(vault))

for (const { width, paragraphs } of [
  { width: 1280, paragraphs: 6 },
  { width: 1600, paragraphs: 80 },
  { width: 800, paragraphs: 30 },
]) {
  test(`paste controls keep the document stationary at ${width}px with ${paragraphs} paragraphs`, async ({ page, context }, info) => {
    info.setTimeout(90_000)
    vault = createFixtureVaultCopy()
    const content = `---\nIs A: Note\n---\n\n# Paste Stability Lab\n\n${Array.from({ length: paragraphs }, (_, index) => `Stable paragraph ${index + 1}.`).join('\n\n')}\n`
    const response = await page.request.post('/api/vault/save', {
      data: { path: path.join(vault, 'note', 'paste-stability-lab.md'), content },
    })
    expect(response.ok()).toBe(true)
    await page.setViewportSize({ width, height: 900 })
    await openFixtureVaultDesktopHarness(page, vault, { isGitRepo: false, expectedReadyTitle: 'Notes' })
    const gitPrompt = page.getByRole('dialog', { name: 'Enable Git for this vault?' })
    await gitPrompt.getByRole('button', { name: 'Not now', exact: true }).click()
    await expect(gitPrompt).toBeHidden()
    await page.keyboard.press(shortcut('p'))
    const palette = page.getByTestId('quick-open-palette')
    await palette.getByPlaceholder('Search notes...').fill('Paste Stability Lab')
    await palette.getByText('Paste Stability Lab', { exact: true }).first().click()
    const editor = page.locator('.bn-editor')
    await expect(editor.getByRole('heading', { name: 'Paste Stability Lab', exact: true })).toBeVisible()

    const target = editor.getByText(`Stable paragraph ${Math.ceil(paragraphs / 2)}.`, { exact: true })
    await target.click()
    await page.keyboard.press('End')
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.evaluate(() => navigator.clipboard.writeText(' Pasted marker'))
    // Let the normal paste and adjustment timeout run through the real editor.
    await page.clock.install()
    const before = await geometry(target)
    await page.keyboard.press(shortcut('v'))
    const toolbar = page.getByRole('toolbar', { name: 'Adjust paste', exact: true })
    await expect(toolbar).toBeVisible()
    const pasted = editor.getByText(/Stable paragraph \d+\.\s*Pasted marker/)
    await expect(pasted).toBeVisible()
    await page.clock.runFor(500)
    const during = await geometry(pasted)
    await page.screenshot({ path: info.outputPath('paste-controls-visible.png') })
    expect.soft(during).toEqual(before)

    await page.clock.runFor(15_000)
    await expect(toolbar).toHaveCount(0)
    expect(await geometry(pasted)).toEqual(before)
  })
}
