import { createRandom } from '@/lib/random'

export const REGIONS = ['Zurich', 'Bern', 'Basel', 'Geneva', 'Lugano', 'Lucerne']
const CUSTOMERS = 200_000

export interface Orders {
  count: number
  region: Uint8Array
  month: Uint8Array
  customer: Uint32Array
  amount: Float32Array
}

export function createOrders(count: number): Orders {
  const random = createRandom(count)
  const orders: Orders = {
    count,
    region: new Uint8Array(count),
    month: new Uint8Array(count),
    customer: new Uint32Array(count),
    amount: new Float32Array(count),
  }
  for (let i = 0; i < count; i++) {
    const region = Math.floor(random() * REGIONS.length)
    const month = Math.floor(random() * 12)
    orders.region[i] = region
    orders.month[i] = month
    orders.customer[i] = Math.floor(random() ** 2 * CUSTOMERS)
    orders.amount[i] = (10 + random() ** 3 * 600) * (1 + 0.4 * Math.sin(month * 0.7 + region))
  }
  return orders
}

export interface Report {
  region: number
  orders: number
  revenue: number
  medianOrder: number
  /** Share of customers with more than one order, from 0 to 1. */
  returning: number
  months: number[]
}

export function buildReport({ count, region: regions, month, customer, amount }: Orders, region: number): Report {
  const amounts: number[] = []
  const perCustomer = new Map<number, number>()
  const months = new Array<number>(12).fill(0)
  let revenue = 0
  for (let i = 0; i < count; i++) {
    if (regions[i] !== region) continue
    amounts.push(amount[i])
    revenue += amount[i]
    months[month[i]] += amount[i]
    perCustomer.set(customer[i], (perCustomer.get(customer[i]) ?? 0) + 1)
  }
  const sorted = Float32Array.from(amounts).sort()
  let returning = 0
  for (const orders of perCustomer.values()) if (orders > 1) returning++
  return {
    region,
    orders: amounts.length,
    revenue,
    medianOrder: sorted[sorted.length >> 1] ?? 0,
    returning: returning / Math.max(1, perCustomer.size),
    months,
  }
}
