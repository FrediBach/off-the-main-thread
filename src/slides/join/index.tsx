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
  id: 'algorithm-first',
  chapter: 'Main thread',
  title: 'Matching orders to customers takes far too long',
  question: 'Which version visits fewer customers as the lists grow?',
  problem: 'An order list needs each customer’s name, and the two come from different API calls. A find() inside a map() looks harmless and is instant with test data. But it walks the customer list again for every order, so ten times the data takes a hundred times as long.',
  fix: 'Build a Map from customer id to customer once, then look each one up directly. Ten times the data now takes about ten times as long. Keep the first entry for each id so duplicate keys behave as they did with find().',
  caveat: 'Look for this before reaching for anything else in this deck. A worker would only move the wait, and a pool of eight could cut it to an eighth at best. For a few dozen items, find() is perfectly fine.',
  agent: {
    title: 'Fix the algorithm first',
    prompt: 'Look for `find()`, `filter()`, `includes()` or `indexOf()` inside a loop over another list. Replace it with a `Map` or `Set` built once before the loop. Keep the behaviour for missing and duplicate keys: `find()` returns the first match, a `Map` built from entries keeps the last. Do this before you consider workers, WebAssembly or the GPU. Leave lists of a few dozen items alone.',
  },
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
  params: [{
    id: 'size', label: 'Number of orders', initial: 20000,
    options: [2000, 20000, 40000].map((value) => ({ value, label: `${formatNumber(value)} orders` })),
  }],
  metrics: [
    { key: 'total', label: 'Time to finish', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'visits', label: 'Customers visited', unit: '', better: 'lower' },
  ],
  Stage,
}
