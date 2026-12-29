import { expect, test } from '@playwright/test'

const cases = [
  'instant-feedback', 'backpressure', 'cancel-obsolete', 'code-splitting', 'request-waterfall',
  'hero-discovery', 'layout-stability', 'retained-history', 'reuse-buffers', 'pause-invisible', 'batching',
]

for (const id of cases) {
  test(`compare the two versions of ${id}`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto('/#/' + id)
    const results = page.getByRole('region', { name: 'Results' })
    const demo = page.getByRole('region', { name: 'Demo' })
    const repeat = process.env.REFERENCE_RUN === '1'
    const button = repeat ? page.getByLabel(/Compare three times/) : page.getByRole('button', { name: /Compare both/ })
    await button.click()
    await expect(results.getByText(repeat ? 'median of 3 runs' : '1 run', { exact: true })).toHaveCount(2, { timeout: 22000 })
    await results.getByText('Show table').click()
    const rows = await results.locator('tbody tr').evaluateAll((rows) =>
      rows.map((row) => Array.from(row.querySelectorAll('td'), (cell) => cell.innerText)))
    if (repeat) console.log(id, JSON.stringify(rows))
    const numeric = rows.map((row) => [1, 3].map((column) => parseFloat(row[column].replaceAll(',', ''))))
    expect(numeric[0].every(Number.isFinite)).toBe(true)
    if (id === 'backpressure') expect(numeric[2]).toEqual([100, 2])
    if (id === 'retained-history') expect(numeric[0]).toEqual([18, 2])
    if (id === 'reuse-buffers') expect(numeric[0][0]).toBeGreaterThan(numeric[0][1] * 40)
    if (id === 'layout-stability') {
      // The 88px panel also separates two previously collapsing margins.
      expect(numeric[0]).toEqual([96, 0])
      expect(numeric[1][0]).toBeGreaterThan(0)
      expect(numeric[1][1]).toBe(0)
    }
    if (id === 'request-waterfall') expect(numeric[2]).toEqual([4, 3])
    if (id === 'pause-invisible') {
      expect(numeric[0][0]).toBe(432)
      expect(numeric[0][1]).toBeGreaterThan(0)
      expect(numeric[0][1]).toBeLessThan(432)
    }
    if (id === 'cancel-obsolete') await expect(demo).toContainText(/\d+ matches/)
    if (id === 'code-splitting') {
      expect(numeric[0][0]).toBeGreaterThan(numeric[0][1])
      await expect(page.frameLocator('iframe').locator('aside')).toContainText('10000 route suggestions')
    }
    if (id === 'hero-discovery') await expect(page.frameLocator('iframe').locator('img')).toBeVisible()
    expect(errors).toEqual([])
  })
}

test('the cover and skill skip the demo code', async ({ page }) => {
  const loaded: string[] = []
  page.on('request', (request) => {
    if (request.resourceType() === 'script') loaded.push(request.url())
  })
  await page.goto('/')
  await expect(page.locator('main h1')).toHaveText('Off the main thread')
  await page.locator('main a[href="#/performance-skill"]').first().click()
  await expect(page.locator('pre')).toContainText('Bound the number of batches in flight')
  expect(loaded.some((url) => /\/(slide-view|batching|hero|scatter)-/.test(url))).toBe(false)
  await page.goto('/#/hero-discovery')
  await expect(page.getByRole('region', { name: 'Demo' })).toBeVisible()
  expect(loaded.some((url) => url.includes('/hero-'))).toBe(true)
})

test('a shortcut during a slow download is scoped to that visit', async ({ page }) => {
  let release!: () => void
  const ready = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/assets/autosave-*.js', async (route) => {
    await ready
    await route.continue()
  })
  await page.goto('/#/autosave', { waitUntil: 'domcontentloaded' })
  await expect(page.getByText('Loading…', { exact: true })).toBeVisible()
  await page.keyboard.press('2')
  release()
  const selected = page.getByRole('button', { name: '2 Optimised' })
  await expect(selected).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('heading', { name: 'The export button feels broken' })).toBeVisible()
  await expect(selected).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Try export' }).click()
  await expect(page.getByText(/Click · wait .* handlers .* to paint/)).toBeVisible()
})
