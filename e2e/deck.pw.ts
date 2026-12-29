import { readFile } from 'node:fs/promises'
import { expect, type Page, test } from '@playwright/test'

const run = (page: Page) => page.getByRole('button', { name: 'Run', exact: true })
const compare = (page: Page) => page.getByRole('button', { name: /Compare both/ })
const results = (page: Page) => page.getByRole('region', { name: 'Results' })

test('an aborted save releases the controls and can be retried', async ({ page }) => {
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args)
      IDBObjectStore.prototype.put = put
      this.transaction.abort()
      return request
    }
  })
  await page.goto('/#/autosave')
  await page.keyboard.press('2')
  await run(page).click()
  await expect(page.getByRole('alert')).toContainText(/aborted/)
  await expect(compare(page)).toBeEnabled()
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByText(/Saved 1×/)).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await run(page).click()
  await expect(results(page)).toContainText('1 run')
  await expect(compare(page)).toBeEnabled()
})

// Control delivery independently of how fast the actual catalogue or index is on this machine.
async function simulateSearch(page: Page, help = false) {
  await page.addInitScript((help) => {
    window.Worker = class extends Worker {
      postMessage(message: { method: string; payload: string; id: number }) {
        if (message.method !== 'search') return super.postMessage(message)
        const { payload, id } = message
        const start = performance.timeOrigin + performance.now()
        const value = help ? { titles: [payload], found: 1 } : [payload]
        const deliver = () => {
          this.dispatchEvent(new MessageEvent('message', {
            data: { id, value, start, end: performance.timeOrigin + performance.now(), ok: true },
          }))
          document.body.dataset.delivered = payload
        }
        if (help) setTimeout(deliver, payload === 'r' ? 800 : 5)
        else window.addEventListener('deliver', deliver, { once: true })
      }
    }
  }, help)
}

test('replacement and clear invalidate pending search replies', async ({ page }) => {
  await simulateSearch(page)
  await page.goto('/#/search-as-you-type')
  await page.keyboard.press('2')
  const input = page.getByRole('searchbox')
  await input.fill('headphones')
  await input.fill('tripod')
  const deliver = () => page.evaluate(() => window.dispatchEvent(new Event('deliver')))
  await deliver()
  await expect(page.locator('body')).toHaveAttribute('data-delivered', 'headphones')
  await expect(page.getByText('Searching…')).toBeVisible()
  await expect(page.locator('main li')).toHaveCount(0)
  await deliver()
  await expect(page.locator('main li')).toHaveText('tripod')
  await input.fill('keyboard')
  await input.clear()
  await deliver()
  await expect(page.locator('body')).toHaveAttribute('data-delivered', 'keyboard')
  await expect(page.locator('main li')).toHaveCount(0)
  await expect(page.getByText(/Type a product/)).toBeVisible()
})

test('time to first displayed result skips a delayed stale reply', async ({ page }) => {
  await simulateSearch(page, true)
  await page.goto('/#/index-ahead')
  await run(page).click()
  await results(page).getByText('Show table').click()
  const first = await results(page).locator('tbody tr').first().locator('td').nth(1).innerText()
  expect(parseFloat(first)).toBeGreaterThanOrEqual(120)
  expect(parseFloat(first)).toBeLessThan(750)
})

for (const [id, reason] of [
  ['heatmap', 'no WebGPU adapter'],
  ['shared-memory', 'SharedArrayBuffer is not available'],
  ['scroll-effects', 'does not support animation-timeline'],
]) {
  test(`${id} explains missing support and leaves only the baseline runnable`, async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'gpu', { value: { requestAdapter: () => new Promise((resolve) => setTimeout(() => resolve(null), 800)) } })
      Object.defineProperty(window, 'crossOriginIsolated', { value: false })
      const supports = CSS.supports.bind(CSS)
      CSS.supports = (condition: string) => !condition.includes('animation-timeline') && supports(condition)
    })
    await page.goto('/#/' + id)
    const controls = page.getByRole('region', { name: 'Controls' })
    if (id === 'heatmap') {
      await expect(controls).toContainText('Checking for WebGPU')
      await expect(compare(page)).toBeDisabled()
      await page.keyboard.press('c')
    }
    await expect(controls).toContainText(reason)
    await expect(compare(page)).toBeDisabled()
    await expect(page.getByLabel(/Compare three times/)).toBeDisabled()
    await page.keyboard.press('c')
    await page.keyboard.press('2')
    await expect(run(page)).toBeDisabled()
    await expect(controls).toContainText(reason)
    await page.keyboard.press('1')
    await run(page).click()
    await expect(results(page)).toContainText('1 run', { timeout: 12000 })
    await expect(run(page)).toBeEnabled()
  })
}

test('skip navigation, reduced motion and explicit playback', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/loading-animation')
  await page.keyboard.press('Tab')
  await expect(page.getByText('Skip slide navigation')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()
  for (const key of ['1', '2']) {
    await page.keyboard.press(key)
    const bar = page.locator('.loader > div')
    await expect(bar).toHaveCSS('transform', 'none')
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    await expect(bar).not.toHaveCSS('transform', 'none')
    await page.getByRole('button', { name: 'Pause', exact: true }).click()
    await expect(bar).toHaveCSS('transform', 'none')
  }
})

test('alternating comparisons keep local summaries visible in presentation view', async ({ page }) => {
  await page.goto('/#/csv-import')
  await expect(page.getByRole('link', { name: /CSV import.*Reference run/ })).toHaveAccessibleName(/Longest frame.*Default settings.*500,000 rows/)
  await page.getByLabel('Presentation view').click()
  await page.evaluate(() => {
    const status = document.querySelector('article [role=status]')!
    new MutationObserver(() => {
      const version = status.textContent.split(' ')[0]
      document.body.dataset.order = (document.body.dataset.order ?? '') + version[0]
    }).observe(status, { childList: true, characterData: true, subtree: true })
  })
  await page.getByLabel(/Compare three times/).click()
  await expect(page.getByText(/run 6 of 6 complete/)).toBeAttached({ timeout: 20000 })
  await expect(page.locator('body')).toHaveAttribute('data-order', 'UOOUUO')
  await expect(results(page).getByText('median of 3 runs')).toHaveCount(2)
  await expect(results(page).getByText('Longest frame', { exact: true })).toBeInViewport()
  await expect(results(page).getByText('Time to finish', { exact: true })).toBeInViewport()
  await expect(page.getByText('Trade-off')).toBeInViewport()
  expect(await results(page).evaluate((panel) => panel.getBoundingClientRect().bottom)).toBeLessThanOrEqual(768)
  await page.getByText('All metrics').click()
  await expect(results(page)).toContainText('Excess frame time over 50 ms')
})

for (const width of [320, 390]) {
  test(`populated stages at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    for (const id of ['index-ahead', 'heatmap', 'worker-results', 'streamed-rows']) {
      await page.goto('/#/' + id)
      const stage = page.getByRole('region', { name: 'Demo' })
      await run(page).click()
      await expect(results(page)).toContainText('1 run', { timeout: 12000 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth), id).toBe(width)
      if (id === 'index-ahead') {
        expect(await page.getByRole('searchbox').evaluate((input) => input.clientWidth)).toBeGreaterThan(180)
      } else if (id === 'heatmap') {
        const map = await stage.locator('canvas').first().boundingBox()
        expect(map!.width).toBeLessThan(width)
        expect(await stage.locator('svg').first().boundingBox()).toEqual(map)
      } else {
        expect(await stage.locator('table').evaluate((table) => {
          const box = table.parentElement!
          box.scrollTo(box.scrollWidth, box.scrollHeight)
          const cell = table.querySelector('tbody tr:last-child td:last-child')!.getBoundingClientRect()
          return cell.right <= box.getBoundingClientRect().right + 1 && cell.bottom <= box.getBoundingClientRect().bottom + 1
        })).toBe(true)
      }
    }
  })
}

test('standalone copy and skill download match the visible text', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/#/transferables')
  await page.getByRole('button', { name: 'Copy' }).click()
  await expect(page.getByRole('button', { name: 'Copied', exact: true })).toBeVisible()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied).toContain('Confirm this is the bottleneck.')
  expect(copied.replaceAll('`', '')).toBe(await page.locator('section').filter({ hasText: 'Prompt for your coding agent' }).locator('p').innerText())
  await page.goto('/#/performance-skill')
  const download = page.waitForEvent('download')
  await page.getByText('Download SKILL.md').click()
  const file = await readFile(await (await download).path(), 'utf8')
  expect(file).toBe(await page.locator('pre').textContent())
})

test('a loader update shows its timestamp and the animation pauses again after the run', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#/loading-animation')
  await run(page).click()
  const tick = results(page).locator('line[stroke-width="1.5"]:not([stroke-dasharray])').first()
  // Target the tick itself to avoid rounding its subpixel position to a neighbouring mark.
  await tick.dispatchEvent('pointermove', { pointerType: 'mouse' })
  await expect(results(page)).toContainText(/moved by script at .* ms/)
  await expect(page.locator('.loader > div')).toHaveCSS('transform', 'none')
})

test('the once-per-frame message baseline receives price snapshots', async ({ page }) => {
  await page.goto('/#/shared-memory')
  await page.getByLabel('Unoptimised delivery').click()
  await page.getByRole('option', { name: 'Once per frame' }).click()
  await run(page).click()
  await results(page).getByText('Show table').click()
  const messages = results(page).locator('tr').filter({ hasText: 'Messages in 3 s' })
  expect(Number(await messages.locator('td').nth(1).innerText())).toBeGreaterThan(0)
})

test('package recommendations follow the slide in both views', async ({ page }) => {
  await page.goto('/#/long-table')
  const heading = page.getByRole('heading', { name: 'Don’t reinvent the wheel' })
  const link = page.getByRole('link', { name: 'TanStack Virtual' })
  await expect(heading).toBeVisible()
  await expect(link).toHaveAttribute('href', 'https://tanstack.com/virtual/latest/docs/api/virtualizer')
  await expect(link).toHaveAttribute('target', '_blank')
  await page.getByLabel('Presentation view').click()
  await expect(link).toBeInViewport()

  await page.goto('/#/algorithm-first')
  await expect(page.getByText('Trade-off')).toBeVisible()
  await expect(heading).toHaveCount(0)
})

test('the first comparison exposes both order timings in the browser', async ({ page }) => {
  await page.goto('/#/')
  await page.getByRole('link', { name: 'Try recording a trace on slide 1' }).click()
  await expect(page.getByRole('heading', { name: 'How to measure' })).toBeVisible()
  await compare(page).click()
  await expect(page.getByText(/run 2 of 2 complete/)).toBeAttached()
  const names = await page.evaluate(() => performance.getEntriesByType('measure')
    .filter(({ name }) => name.startsWith('Orders: '))
    .map(({ name }) => name))
  expect(names).toEqual(['Orders: find', 'Orders: Map'])
})
