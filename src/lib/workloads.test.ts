import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { instantiateKernels } from '@/wasm/kernels'
import { createDrawing } from '@/slides/autosave/drawing'
import { BAD_EMAIL, BAD_IBAN, BAD_ZIP, VALID, createAddresses, validateAddress } from '@/slides/batching/addresses'
import { BarcodeChecker, STRIDE, createBarcodeFile, isValidEan } from '@/slides/boundary/barcodes'
import { splitBlocks, createAnswer } from '@/slides/chat/markdown'
import { JsBlur, WasmBlur, gaussianWeights } from '@/slides/blur/blur'
import { generateCsv, importOrders, parseCsv } from '@/slides/csv/orders'
import { createPeople, filterPeople } from '@/slides/filter/people'
import { createNetwork, createNodes, heatAt, stepOnCpu } from '@/slides/graph/network'
import { buildIndex, createArticles, searchIndex } from '@/slides/index-ahead/articles'
import { REGIONS, buildReport, createOrders } from '@/slides/intent/reports'
import { createShop, joinWithFind, joinWithMap } from '@/slides/join/orders'
import { createBookings, encodeBookings } from '@/slides/ndjson/bookings'
import { LineSplitter } from '@/slides/ndjson/lines'
import { GRID_HEIGHT, GRID_WIDTH, createVisits, splatDensity } from '@/slides/heatmap/visits'
import { createCatalogue, prefixDistance, search } from '@/slides/search/catalogue'
import { DAYS, createSales, revenuePerWeek, runningTotals, sumByFilter, sumByTotals } from '@/slides/totals/sales'
import { TOPICS, VectorIndex, articleTitle, topMatches } from '@/slides/vectors/vectors'
import { visibleRange } from '@/slides/virtual/window'
import { describeChange, formatNumber } from './format'
import { createRandom } from './random'

const kernels = () => instantiateKernels(readFileSync('src/wasm/kernels.wasm'))

describe('csv', () => {
  it('handles quotes, commas and newlines inside fields', () => {
    expect(parseCsv('a,"b, ""c"""\r\n"x\ny",z')).toEqual([['a', 'b, "c"'], ['x\ny', 'z']])
  })
  it('imports every generated row and counts bad ones', () => {
    const summary = importOrders(generateCsv(500) + '\n501,not a date,CH,Rug,1,2')
    expect(summary.rows).toBe(501)
    expect(summary.invalid).toBe(1)
    expect(summary.countries.reduce((sum, c) => sum + c.orders, 0)).toBe(500)
  })
})

describe('search', () => {
  it('measures distance to the closest prefix', () => {
    expect(prefixDistance('head', 'headphones')).toBe(0)
    expect(prefixDistance('haed', 'headphones')).toBe(2)
    expect(prefixDistance('headphnes', 'headphones')).toBe(1)
  })
  it('finds products despite typos', () => {
    const results = search(createCatalogue(5000), 'wireles headphnes')
    expect(results).toHaveLength(6)
    for (const name of results) expect(name).toMatch(/wireless headphones/)
  })
})

describe('address validation', () => {
  const valid = { name: 'A', email: 'a@example.com', zip: '8005', iban: 'CH93 0076 2011 6238 5295 7' }
  it('accepts a valid row and flags each problem', () => {
    expect(validateAddress(valid)).toBe(VALID)
    expect(validateAddress({ ...valid, email: 'nope' })).toBe(BAD_EMAIL)
    expect(validateAddress({ ...valid, zip: '012' })).toBe(BAD_ZIP)
    expect(validateAddress({ ...valid, iban: 'CH9400762011623852957' })).toBe(BAD_IBAN)
  })
  it('generates mostly valid rows', () => {
    const errors = createAddresses(2000).filter((row) => validateAddress(row) !== VALID).length
    expect(errors).toBeGreaterThan(100)
    expect(errors).toBeLessThan(300)
  })
})

describe('wasm kernels', () => {
  it('blurs to the same pixels as the JavaScript version', async () => {
    const random = createRandom(1)
    const [w, h] = [61, 37]
    const source = Uint8ClampedArray.from({ length: w * h * 4 }, () => random() * 256)
    const js = new JsBlur(source, w, h)
    const wasm = new WasmBlur(await kernels(), source, w, h)
    for (const radius of [1, 4, 32]) {
      const expected = js.run(radius)
      const actual = wasm.run(radius)
      let worst = 0
      for (let i = 0; i < expected.length; i++) worst = Math.max(worst, Math.abs(expected[i] - actual[i]))
      expect(worst).toBeLessThanOrEqual(1)
    }
  })
  it('weights sum to one', () => {
    expect(gaussianWeights(9).reduce((a, b) => a + b)).toBeCloseTo(1, 5)
  })
  it('ranks the same articles as JavaScript, from the right topic', async () => {
    const index = new VectorIndex(await kernels(), 3000)
    index.fill(0, 3000)
    TOPICS.forEach((topic, t) => {
      index.setQuery(t)
      const js = topMatches(index.scoreJs(), 5)
      const wasm = topMatches(index.scoreWasm(), 5)
      expect(wasm.map((m) => m.index)).toEqual(js.map((m) => m.index))
      expect(wasm[0].score).toBeCloseTo(js[0].score, 4)
      for (const match of wasm) expect(topic.articles).toContain(articleTitle(match.index))
    })
  })
})

describe('heatmap', () => {
  it('moves the peak with the time of day', () => {
    const visits = createVisits(20000)
    const grid = new Float32Array(GRID_WIDTH * GRID_HEIGHT)
    const peakRow = (hour: number) => {
      const peak = splatDensity(visits, hour, grid)
      return Math.floor(grid.indexOf(peak) / GRID_WIDTH)
    }
    expect(peakRow(12.5)).toBeGreaterThan(GRID_HEIGHT / 2) // Food court
    expect(peakRow(18.5)).toBeLessThan(GRID_HEIGHT / 2) // Grocery
  })
})

describe('describeChange', () => {
  it('phrases ratios in the right direction', () => {
    expect(describeChange(500, 10)).toBe('50× lower')
    expect(describeChange(10, 60)).toBe('6.0× higher')
    expect(describeChange(100, 104)).toBe('4% higher')
    expect(describeChange(0, 5)).toBeNull()
  })
  it('shortens very large counts', () => {
    expect(formatNumber(200065981)).toBe('200.1M')
    expect(formatNumber(1000000)).toBe('1,000,000')
  })
})

describe('orders', () => {
  it('keeps the first matching customer and leaves missing IDs unmatched', () => {
    const { customers: [first], orders } = createShop(1)
    const customers = [first, { ...first, name: 'Duplicate' }]
    const rows = [...orders, { ...orders[0], customerId: 'missing' }]
    expect(joinWithMap(rows, customers)).toEqual(joinWithFind(rows, customers))
    expect(joinWithMap(rows, customers).map((row) => row.customer)).toEqual([first, undefined])
  })
  it('joins the same rows with a Map as with find()', () => {
    const { orders, customers } = createShop(300)
    const rows = joinWithMap(orders, customers)
    expect(rows).toEqual(joinWithFind(orders, customers))
    for (const row of rows) expect(row.customer?.id).toBe(row.customerId)
  })
})

describe('visible rows', () => {
  it('covers the view and stays inside the list', () => {
    expect(visibleRange(0, 224, 32, 1000, 8)).toEqual({ from: 0, to: 15 })
    expect(visibleRange(3210, 224, 32, 1000, 8)).toEqual({ from: 92, to: 116 })
    expect(visibleRange(1000 * 32 - 224, 224, 32, 1000, 8)).toEqual({ from: 985, to: 1000 })
    expect(visibleRange(0, 224, 32, 3, 8)).toEqual({ from: 0, to: 3 })
  })
})

describe('barcodes', () => {
  it('knows a valid EAN-13', () => {
    expect(isValidEan('4006381333931')).toBe(true)
    expect(isValidEan('4006381333932')).toBe(false)
    expect(isValidEan('400638133393')).toBe(false)
    expect(isValidEan('40063813339x1')).toBe(false)
  })
  it('finds the same errors in all three versions', async () => {
    const count = 20000
    const file = createBarcodeFile(count)
    expect(file.length).toBe(count * STRIDE)
    const checker = new BarcodeChecker(await kernels(), count)
    const invalid = checker.inJavaScript(file)
    expect(invalid).toBeGreaterThan(count * 0.01)
    expect(checker.oneByOne(file)).toBe(invalid)
    expect(checker.allAtOnce(file)).toBe(invalid)
  })
})

describe('graph', () => {
  it('lists every edge from both ends', () => {
    const { count, edges, offsets, neighbours } = createNetwork(500)
    expect(offsets[count]).toBe(edges.length)
    for (let e = 0; e < edges.length; e += 2) {
      const [a, b] = [edges[e], edges[e + 1]]
      expect([...neighbours.subarray(offsets[a], offsets[a + 1])]).toContain(b)
      expect([...neighbours.subarray(offsets[b], offsets[b + 1])]).toContain(a)
    }
  })
  it('pulls linked nodes together and stays in view', () => {
    const network = createNetwork(700)
    const nodes = createNodes(700)
    const linkLength = () => {
      let sum = 0
      for (let e = 0; e < network.edges.length; e += 2) {
        const [a, b] = [network.edges[e] * 4, network.edges[e + 1] * 4]
        sum += Math.hypot(nodes[a] - nodes[b], nodes[a + 1] - nodes[b + 1])
      }
      return sum / (network.edges.length / 2)
    }
    const before = linkLength()
    const forces = new Float32Array(1400)
    for (let i = 0; i < 200; i++) stepOnCpu(nodes, forces, network, heatAt(i))
    expect(linkLength()).toBeLessThan(before / 4)
    for (let i = 0; i < 700; i++) {
      expect(Math.abs(nodes[i * 4])).toBeLessThan(4)
      expect(Math.abs(nodes[i * 4 + 1])).toBeLessThan(1.3)
    }
  })
})

describe('streamed Markdown', () => {
  /** Feeds the text in pieces, the way the slide does. */
  const stream = (text: string, nextLength: () => number) => {
    let finished: string[] = []
    let open = ''
    for (let at = 0; at < text.length; ) {
      const length = nextLength()
      const next = splitBlocks(open + text.slice(at, at + length))
      finished = finished.concat(next.finished)
      open = next.open
      at += length
    }
    return { finished, open }
  }
  it('gives the same blocks in pieces of any length as all at once', () => {
    const text = createAnswer(6000)
    const whole = splitBlocks(text)
    expect(whole.finished.length).toBeGreaterThan(20)
    const random = createRandom(4)
    expect(stream(text, () => 1)).toEqual(whole)
    expect(stream(text, () => 4)).toEqual(whole)
    expect(stream(text, () => 1 + Math.floor(random() * 90))).toEqual(whole)
  })
  it('keeps code with blank lines together and leaves the end open', () => {
    const code = '```ts\na()\n\nb()\n```'
    expect(splitBlocks(`Intro\n${code}\n\nNot yet`)).toEqual({ finished: ['Intro', code], open: 'Not yet' })
    expect(splitBlocks('```ts\na()\n\nb()\n').finished).toEqual([])
  })
})

describe('streamed rows', () => {
  it('reads the same bookings as a JSON array, wherever the chunks end', () => {
    const bookings = createBookings(40)
    const bytes = encodeBookings(bookings, 'ndjson')
    // One byte at a time also splits the letters with two bytes, such as ü.
    for (const size of [1, 7, 1000, bytes.length]) {
      const splitter = new LineSplitter()
      const lines: string[] = []
      for (let at = 0; at < bytes.length; at += size) lines.push(...splitter.push(bytes.subarray(at, at + size)))
      lines.push(...splitter.end())
      expect(lines.map((line) => JSON.parse(line))).toEqual(bookings)
    }
    expect(JSON.parse(new TextDecoder().decode(encodeBookings(bookings, 'json')))).toEqual(bookings)
  })
  it('returns a last line without a line break', () => {
    const splitter = new LineSplitter()
    expect(splitter.push(new TextEncoder().encode('1\n2'))).toEqual(['1'])
    expect(splitter.end()).toEqual(['2'])
  })
})

describe('people filter', () => {
  it('narrows down with each letter and ignores case', () => {
    const people = createPeople(500)
    const counts = ['', 'anna', 'ANNA KE'].map((text) => filterPeople(people, text).length)
    expect(counts[0]).toBe(500)
    expect(counts[1]).toBeLessThan(counts[0])
    expect(counts[2]).toBeLessThan(counts[1])
    expect(counts[2]).toBeGreaterThan(0)
  })
})

describe('whiteboard', () => {
  it('has about the size it was asked for', () => {
    const { length } = JSON.stringify(createDrawing(500))
    expect(length).toBeGreaterThan(495_000)
    expect(length).toBeLessThan(510_000)
  })
})

describe('running totals', () => {
  const sales = createSales(3000)
  it('give the same answer as adding up, for any range', () => {
    const totals = runningTotals(sales)
    const random = createRandom(5)
    const ranges = Array.from({ length: 50 }, () => [random() * DAYS, random() * DAYS].sort((a, b) => a - b))
    for (const [from, to] of [[0, DAYS], [0, 0], [DAYS, DAYS], [sales[7].time, sales[9].time], ...ranges]) {
      expect(sumByTotals(sales, totals, from, to)).toEqual(sumByFilter(sales, from, to))
    }
    expect(sumByTotals(sales, totals, 0, DAYS).sales).toBe(3000)
  })
  it('start from sales in order, over the whole year', () => {
    expect(sales.every((sale, i) => i === 0 || sale.time >= sales[i - 1].time)).toBe(true)
    const weeks = revenuePerWeek(sales)
    expect(weeks.every((revenue) => revenue > 0)).toBe(true)
    expect(weeks.at(-1)).toBe(sumByFilter(sales, DAYS - 1, DAYS).revenue)
    expect(weeks.reduce((sum, amount) => sum + amount, 0)).toBe(sumByFilter(sales, 0, DAYS).revenue)
  })
})

describe('help search', () => {
  const articles = createArticles(400)
  const index = buildIndex(articles)
  it('finds the same articles as reading all of them', () => {
    for (const query of ['refund', 'ref', 'refund app', 'Cancel subscr', 'case-1']) {
      const terms = query.toLowerCase().split(' ')
      const expected = articles.filter(({ title, body }) => {
        const words = `${title} ${body}`.toLowerCase().split(/[ .]+/)
        return terms.every((term) => words.some((word) => word.startsWith(term)))
      })
      expect(searchIndex(index, query).found, query).toBe(expected.length)
      expect(expected.length, query).toBeGreaterThan(0)
    }
  })
  it('ranks articles with the words in the title first', () => {
    for (const title of searchIndex(index, 'refund app').titles) expect(title).toMatch(/refund in the app/)
  })
  it('finds nothing for an empty or unknown query', () => {
    expect(searchIndex(index, ' ').found).toBe(0)
    expect(searchIndex(index, 'refund xyz').found).toBe(0)
  })
})

describe('reports', () => {
  it('split all orders by region and month', () => {
    const orders = createOrders(6000)
    const reports = REGIONS.map((_, region) => buildReport(orders, region))
    expect(reports.reduce((sum, report) => sum + report.orders, 0)).toBe(6000)
    for (const { revenue, months, medianOrder, orders: count, returning } of reports) {
      expect(months.reduce((a, b) => a + b)).toBeCloseTo(revenue, 3)
      expect(medianOrder).toBeLessThan(revenue / count) // A few large orders raise the average.
      expect(returning).toBeGreaterThan(0)
      expect(returning).toBeLessThan(1)
    }
  })
})
