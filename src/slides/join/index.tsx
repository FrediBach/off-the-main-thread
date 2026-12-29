import { meta } from './meta'
import { useRef, useState } from 'react'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'
import { type OrderRow, createShop, joinWithFind, joinWithMap } from './orders'

function Stage({ variant, params }: StageProps) {
  const shop = useRef<ReturnType<typeof createShop> | null>(null)
  const [rows, setRows] = useState<OrderRow[]>([])

  useScenario(async (ctx) => {
    if (shop.current?.orders.length !== ctx.params.size) shop.current = createShop(ctx.params.size)
    const { orders, customers } = shop.current
    setRows([])
    await ctx.begin()
    const start = performance.now()
    const joined = (ctx.variant === 'before' ? joinWithFind : joinWithMap)(orders, customers)
    ctx.span('Main', start, performance.now(), 'matching orders to customers')
    await ctx.end()
    setRows(joined.slice(0, 6))
    // Every row up to the match is compared. With a Map, each customer is stored once and each order looked up once.
    const position = new Map(customers.map((customer, i) => [customer.id, i + 1]))
    const compared = orders.reduce((sum, order) => sum + position.get(order.customerId)!, 0)
    return { visits: ctx.variant === 'before' ? compared : customers.length + orders.length }
  })

  return (
    <div className="flex h-full flex-col px-4 py-3 text-sm">
      <div className="flex justify-between">
        <span>{formatNumber(params.size)} orders, {formatNumber(params.size)} customers</span>
        <span className="text-muted-foreground">
          {variant === 'before' ? 'Scans the customer list for every order' : 'Looks each customer up by id'}
        </span>
      </div>
      {rows.length > 0 ? (
        <div className="mt-3 min-h-0 overflow-auto">
          <table className="w-full min-w-max">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="pb-1 font-normal">Order</th>
                <th className="pb-1 font-normal">Customer</th>
                <th className="pb-1 font-normal">City</th>
                <th className="pb-1 text-right font-normal">CHF</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t">
                  <td className="py-1.5">{row.id}</td>
                  <td className="py-1.5">{row.customer?.name ?? 'Unknown'}</td>
                  <td className="py-1.5">{row.customer?.city ?? '—'}</td>
                  <td className="py-1.5 text-right">{formatNumber(row.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="m-auto text-muted-foreground">Run it to match each order with its customer.</p>
      )}
    </div>
  )
}

export const joinSlide: SlideDef = {
  ...meta,
  question: 'How many customer records does each version read as the lists grow?',
  problem: 'The app gets orders and customer names from separate API calls. To find each name, map() calls find() on the customer list. This works well on small test lists, but the search starts over for every order. When both lists grow tenfold, the work grows a hundredfold.',
  fix: 'Build a Map once with customer IDs as keys. Look up each customer by ID. For duplicate IDs, keep the first entry so the result matches find(). With ten times as much data, the work now takes about ten times as long.',
  caveat: 'Look for repeated searches first. One worker moves the same wait off the main thread. Even eight workers can cut the time to one eighth at best. For a few dozen items, find() works well.',
  variants: {
    before: {
      label: 'find() for every order',
      file: 'orders.ts',
      code: `
const rows = orders.map((order) => ({
  ...order,
  customer: customers.find(
    (customer) => customer.id === order.customerId,
  ),
}))`,
    },
    after: {
      label: 'lookup in a Map',
      file: 'orders.ts',
      code: `
const byId = new Map()
for (const customer of customers) {
  // Like find(), keep the first match.
  if (!byId.has(customer.id)) byId.set(customer.id, customer)
}

const rows = orders.map((order) => ({
  ...order,
  customer: byId.get(order.customerId),
}))`,
    },
  },
  Stage,
}
