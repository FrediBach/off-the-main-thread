import { createRandom } from '@/lib/random'

const COUNTRIES = ['CH', 'DE', 'AT', 'FR', 'IT', 'NL', 'BE', 'ES']
const PRODUCTS = ['Desk lamp', 'Chair, oak', 'Shelf "Nord"', 'Rug', 'Side table', 'Sofa, 3 seats']

const quote = (field: string) => (/[",\n]/.test(field) ? `"${field.replaceAll('"', '""')}"` : field)

export function generateCsv(rows: number): string {
  const random = createRandom(rows)
  const lines = ['id,date,country,product,quantity,unit_price']
  for (let i = 1; i <= rows; i++) {
    const day = String(1 + Math.floor(random() * 28)).padStart(2, '0')
    const month = String(1 + Math.floor(random() * 12)).padStart(2, '0')
    const country = COUNTRIES[Math.floor(random() ** 1.6 * COUNTRIES.length)]
    const product = PRODUCTS[Math.floor(random() * PRODUCTS.length)]
    const price = (5 + random() * 400).toFixed(2)
    lines.push(`${i},2026-${month}-${day},${country},${quote(product)},${1 + Math.floor(random() * 5)},${price}`)
  }
  return lines.join('\n')
}

/** RFC 4180 style parser: quoted fields, escaped quotes, newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (quoted) {
      if (char !== '"') field += char
      else if (text[i + 1] === '"') {
        field += '"'
        i++
      } else quoted = false
    } else if (char === '"') quoted = true
    else if (char === ',') {
      row.push(field)
      field = ''
    } else if (char === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else if (char !== '\r') field += char
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows
}

export interface CountrySummary {
  country: string
  orders: number
  revenue: number
}

export interface ImportSummary {
  rows: number
  invalid: number
  countries: CountrySummary[]
}

export function importOrders(text: string): ImportSummary {
  const [, ...rows] = parseCsv(text)
  const byCountry = new Map<string, CountrySummary>()
  let invalid = 0
  for (const [, date, country, , quantity, price] of rows) {
    const amount = Number(quantity) * Number(price)
    if (!country || Number.isNaN(amount) || Number.isNaN(Date.parse(date))) {
      invalid++
      continue
    }
    let entry = byCountry.get(country)
    if (!entry) byCountry.set(country, (entry = { country, orders: 0, revenue: 0 }))
    entry.orders++
    entry.revenue += amount
  }
  const countries = [...byCountry.values()].sort((a, b) => b.revenue - a.revenue)
  return { rows: rows.length, invalid, countries }
}
