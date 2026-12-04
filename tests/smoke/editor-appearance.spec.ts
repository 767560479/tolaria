import { expect, test } from '@playwright/test'
import path from 'node:path'
import { createFixtureVaultCopy, openFixtureVaultDesktopHarness, removeFixtureVaultCopy } from '../helpers/fixtureVault'

let vault: string
const shortcut = (key: string) => `${process.platform === 'darwin' ? 'Meta' : 'Control'}+${key}`
const title = 'Appearance Lab'
const content = '---\ntype: Note\n---\n\n# Appearance Lab\n\n## A clear place to think\n\nReadable text with a visible pointer. 编辑时也能清楚找到鼠标位置。\n\nA second paragraph for selecting and editing text.\n'

test.use({ locale: 'en-US' })

test.beforeEach(async ({ page }) => {
  vault = createFixtureVaultCopy()
  const response = await page.request.post('/api/vault/save', {
    data: { path: path.join(vault, 'note', 'appearance-lab.md'), content },
  })
  expect(response.ok()).toBe(true)
  await page.setViewportSize({ width: 1600, height: 1000 })
  await openFixtureVaultDesktopHarness(page, vault, { isGitRepo: true, expectedReadyTitle: 'Notes' })
  await page.keyboard.press(shortcut('p'))
  const palette = page.getByTestId('quick-open-palette')
  await palette.getByPlaceholder('Search notes...').fill(title)
  await palette.getByText(title, { exact: true }).first().click()
  await expect(palette).toBeHidden()
  await expect(page.locator('.bn-editor').getByRole('heading', { name: title, exact: true })).toBeVisible({ timeout: 30_000 })
})

test.afterEach(() => removeFixtureVaultCopy(vault))

for (const width of [1920, 1280]) {
  test(`context panels preserve editing space and settings remain usable at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 1000 })
    const editor = page.locator('.editor').first()
    const canvas = editor.locator('.editor-scroll-area').first()
    const editorWidth = await editor.evaluate(element => element.getBoundingClientRect().width)
    const canvasWidth = await canvas.evaluate(element => element.getBoundingClientRect().width)
    await page.screenshot({ path: info.outputPath(`workspace-${width}.png`) })
    await page.getByTestId('ai-workspace-floating-button').click()
    const workspace = page.getByTestId('ai-workspace')
    await expect(workspace).toBeVisible()
    await expect(workspace).toHaveCSS('position', editorWidth <= 1040 ? 'absolute' : 'relative')
    if (editorWidth <= 1040) {
      await expect.poll(() => canvas.evaluate(element => element.getBoundingClientRect().width)).toBeCloseTo(canvasWidth, 0)
    }
    await expect.poll(() => workspace.evaluate(element => Math.round(element.getBoundingClientRect().right))).toBeLessThanOrEqual(width)
    const statusTop = await page.getByTestId('status-bar').evaluate(element => element.getBoundingClientRect().top)
    const geometry = await workspace.evaluate(element => {
      const ancestors = []
      for (let current: Element | null = element; current && ancestors.length < 5; current = current.parentElement) {
        const bounds = current.getBoundingClientRect()
        const style = getComputedStyle(current)
        ancestors.push({ className: current.className, position: style.position, containerType: style.containerType, top: bounds.top, height: bounds.height })
      }
      return ancestors
    })
    await expect.poll(() => workspace.evaluate(element => element.getBoundingClientRect().bottom), { message: JSON.stringify(geometry) }).toBeLessThanOrEqual(statusTop)
    await expect(workspace.getByTestId('ai-workspace-composer-controls')).toBeInViewport({ ratio: 1 })
    await page.screenshot({ path: info.outputPath(`ai-panel-${width}.png`) })
    await workspace.getByRole('button', { name: 'Close AI workspace', exact: true }).click()
    await expect(workspace).toBeHidden()
    await expect.poll(() => canvas.evaluate(element => element.getBoundingClientRect().width)).toBeCloseTo(canvasWidth, 0)

    await page.getByTestId('status-settings').click()
    const appearance = page.getByRole('button', { name: 'Appearance', exact: true })
    await appearance.click()
    await expect(appearance).toBeFocused()
    await expect(page.getByTestId('settings-theme-mode')).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeInViewport()
    await page.screenshot({ path: info.outputPath(`settings-${width}.png`) })
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(editor).toBeVisible()
  })
}

for (const theme of ['light', 'dark']) {
  test(`editor pointer stays visible while mouse and keyboard editing work in ${theme} mode`, async ({ page }, info) => {
    if (theme === 'dark') await page.getByTestId('status-theme-mode').click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    const editor = page.locator('.bn-editor')
    const paragraph = editor.getByText('A second paragraph for selecting and editing text.', { exact: true })
    await paragraph.hover()
    const cursor = await paragraph.evaluate(element => getComputedStyle(element).cursor)
    expect(cursor).toMatch(/^url\(/)
    expect(cursor).toMatch(/,\s*text$/)
    const cursorUrl = cursor.match(/^url\("(.+)"\)\s/)?.[1]
    expect(cursorUrl, cursor).toBeTruthy()
    const imageSize = await page.evaluate(async url => {
      const image = new Image()
      image.src = url ?? ''
      await image.decode()
      return [image.naturalWidth, image.naturalHeight]
    }, cursorUrl)
    expect(imageSize).toEqual([32, 32])

    const contrast = await editor.evaluate(element => {
      const luminance = (color: string) => {
        const values = color.match(/[\d.]+/g)?.slice(0, 3).map(Number) ?? []
        const channels = values.map(value => {
          const channel = value / 255
          return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
        })
        return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
      }
      const caret = luminance(getComputedStyle(element).caretColor)
      const canvas = element.closest('.bn-container')
      if (!canvas) throw new Error('Editor canvas is missing')
      const background = luminance(getComputedStyle(canvas).backgroundColor)
      return (Math.max(caret, background) + 0.05) / (Math.min(caret, background) + 0.05)
    })
    expect(contrast).toBeGreaterThanOrEqual(4.5)
    const caretColor = await editor.evaluate(element => getComputedStyle(element).caretColor)

    await paragraph.dblclick()
    await expect.poll(() => page.evaluate(() => window.getSelection()?.toString().length ?? 0)).toBeGreaterThan(0)
    await page.keyboard.press(shortcut('End'))
    await page.keyboard.insertText(' Cursor-check')
    await page.keyboard.press(shortcut('s'))
    await expect.poll(async () => {
      const response = await page.request.get('/api/vault/content', { params: { path: path.join(vault, 'note', 'appearance-lab.md') } })
      return (await response.json() as { content: string }).content
    }).toContain('Cursor-check')
    await page.screenshot({ path: info.outputPath(`editor-${theme}.png`) })

    await page.keyboard.press(shortcut('\\'))
    const raw = page.getByTestId('raw-editor-codemirror').locator('.cm-content')
    await expect(raw).toBeVisible()
    await raw.click()
    await expect(raw).toHaveCSS('cursor', /^url\(/)
    await expect(raw).toHaveCSS('caret-color', caretColor)
    await page.getByTestId('status-settings').hover()
    await expect(page.getByTestId('status-settings')).toHaveCSS('cursor', 'pointer')
    await page.screenshot({ path: info.outputPath(`raw-${theme}.png`) })
  })
}
