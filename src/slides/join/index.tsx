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
    const end = performance.now()
    ctx.span('Main', start, end, 'matching orders to customers')
    await ctx.end()
    // Publish the same interval to DevTools after the benchmark, keeping only the latest pair.
    const label = ctx.variant === 'before' ? 'Orders: find' : 'Orders: Map'
    performance.clearMeasures(label)
    performance.measure(label, { start, end })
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
  question: 'Which version visits fewer customers as the lists grow?',
  problem: 'An order list needs each customer’s name, and the two come from different API calls. A find() inside a map() looks harmless and is instant with test data. But it walks the customer list again for every order, so ten times the data takes a hundred times as long.',
  fix: 'Build a Map from customer id to customer once, then look each one up directly. Ten times the data now takes about ten times as long. Keep the first entry for each id so duplicate keys behave as they did with find().',
  caveat: 'Look for this before reaching for anything else in this deck. A worker would only move the wait, and a pool of eight could cut it to an eighth at best. For a few dozen items, find() is perfectly fine.',
  measurement: (
    <ol className="list-decimal space-y-1 pl-5">
      <li>In Chrome DevTools, open Performance and start recording. Click “Compare both” here. Stop recording when both runs finish.</li>
      <li>In Timings, select “Orders: find” and “Orders: Map” to compare matching time. Inspect the same interval in Main to see which functions ran.</li>
      <li>Click “Clear”, then “3×” with recording off. Keep the list size fixed and compare median times to finish.</li>
    </ol>
  ),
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
