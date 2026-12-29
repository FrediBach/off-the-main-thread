import { meta } from './meta'
import type { SlideDef } from '@/lib/bench/types'
import { useState } from 'react'
import { flushSync } from 'react-dom'
import { nextPaint } from '@/lib/bench/frames'
import { sleep } from '@/lib/bench/run'
import { useScenario } from '@/lib/bench/scenario-context'

const panels = [
  { title: 'Sales', source: 'orders', value: 'CHF 8,430' },
  { title: 'Customers', source: 'people', value: '182' },
  { title: 'Refunds', source: 'returns', value: 'CHF 104' },
  { title: 'Orders', source: 'orders', value: '319' },
]
const delays: Record<string, number> = { orders: 420, people: 180, returns: 300 }

function Stage() {
  const [shown, setShown] = useState<string[]>([])
  useScenario(async (ctx) => {
    setShown([])
    const reads = new Map<string, Promise<void>>()
    let requests = 0
    let first: number | undefined
    const request = async (source: string) => {
      requests++
      const start = performance.now()
      await sleep(delays[source], ctx.signal)
      ctx.span(source, start, performance.now(), 'simulated request')
    }
    await ctx.begin()
    const start = performance.now()
    const load = async ({ source, title }: typeof panels[number]) => {
      if (ctx.variant === 'before') await request(source)
      else {
        if (!reads.has(source)) reads.set(source, request(source))
        await reads.get(source)
      }
      flushSync(() => setShown((old) => [...old, title]))
      await nextPaint()
      first ??= performance.now() - start
    }
    if (ctx.variant === 'before') {
      for (const panel of panels) await load(panel)
    } else await Promise.all(panels.map(load))
    return { first: first!, requests }
  })
  return (
    <div className="flex h-full flex-col gap-3 p-4 text-sm">
      <p className="text-muted-foreground">Today · simulated network</p>
      <div className="grid flex-1 grid-cols-2 gap-2">
        {panels.map(({ title, value, source }) => (
          <div key={title} className="flex flex-col justify-center gap-1 rounded-sm bg-muted px-3">
            <span>{title}</span>
            <strong className="text-base sm:text-2xl">{shown.includes(title) ? value : '—'}</strong>
            <span className="text-xs text-muted-foreground">/{source}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export const waterfallSlide: SlideDef = {
  ...meta,
  question: 'Which panel can you read first?',
  problem: 'Four panels fetch their data in order. Sales and order count even request the same order list twice. Each mount waits for the one before it.',
  fix: 'Start the three independent reads together. Share the orders promise and render each panel as soon as its own data arrives.',
  caveat: 'These requests use fixed delays of 180 to 420 ms. The cache lasts one dashboard load. Real dashboards need per-panel error handling, refresh rules and limits on concurrency.',
  library: {
    name: 'TanStack Query',
    url: 'https://tanstack.com/query/latest/docs/framework/react/guides/parallel-queries',
    description: 'runs independent queries in parallel. Give panels that need the same orders the same query key so they share the request.',
  },
  variants: {
    before: {
      label: 'one panel at a time', file: 'dashboard.ts',
      code: `
for (const panel of panels) {
  panel.show(await read(panel.source))
}`,
    },
    after: {
      label: 'share independent reads', file: 'dashboard.ts',
      code: `
const reads = new Map()
await Promise.all(panels.map(async panel => {
  const key = panel.source
  if (!reads.has(key)) reads.set(key, read(key))
  try {
    panel.show(await reads.get(key))
  } catch (error) {
    panel.showError(error)
  }
}))`,
    },
  },
  Stage,
}
