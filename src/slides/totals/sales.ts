import { createRandom } from '@/lib/random'

export const DAYS = 365

export interface Sale {
  /** Days since the start of the year, with the time of day as a fraction. */
  time: number
  /** In Rappen, so that sums are exact. */
  amount: number
}

export interface RangeSummary {
  sales: number
  revenue: number
}

/** A year of sales, ordered by time. */
export function createSales(count: number): Sale[] {
  const random = createRandom(count)
  return Array.from({ length: count }, (_, i) => {
    const time = ((i + random()) / count) * DAYS
    const season = 1 + 0.45 * Math.sin((time / DAYS) * 9) + (time > 325 && time < 359 ? 0.7 : 0)
    return { time, amount: Math.round((500 + random() * 9500) * season) }
  })
}

export function sumByFilter(sales: Sale[], from: number, to: number): RangeSummary {
  const inRange = sales.filter((sale) => sale.time >= from && sale.time < to)
  return { sales: inRange.length, revenue: inRange.reduce((sum, sale) => sum + sale.amount, 0) }
}

/** Entry i is the revenue of the first i sales. */
export function runningTotals(sales: Sale[]): Float64Array {
  const totals = new Float64Array(sales.length + 1)
  for (let i = 0; i < sales.length; i++) totals[i + 1] = totals[i] + sales[i].amount
  return totals
}

/** Position of the first sale at or after a time, by binary search. */
export function firstSaleFrom(sales: Sale[], time: number): number {
  let low = 0
  let high = sales.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (sales[middle].time < time) low = middle + 1
    else high = middle
  }
  return low
}

export function sumByTotals(sales: Sale[], totals: Float64Array, from: number, to: number): RangeSummary {
  const start = firstSaleFrom(sales, from)
  const end = firstSaleFrom(sales, to)
  return { sales: end - start, revenue: totals[end] - totals[start] }
}

export function revenuePerWeek(sales: Sale[]): number[] {
  const weeks = new Array<number>(Math.ceil(DAYS / 7)).fill(0)
  for (const sale of sales) weeks[Math.floor(sale.time / 7)] += sale.amount
  // The last week has a single day.
  weeks[weeks.length - 1] *= 7 / (DAYS % 7 || 7)
  return weeks
}
