import { meta } from './meta'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/button'
import { nextFrame, nextPaint } from '@/lib/bench/frames'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps, VariantId } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'
import { createRandom } from '@/lib/random'
import { visibleRange } from './window'

const ROW_HEIGHT = 32
const VIEW_HEIGHT = 224
const EXTRA = 8
const SCROLL_FRAMES = 40

interface Invoice {
  id: number
  customer: string
  city: string
  due: string
  amount: number
  paid: boolean
}

const CUSTOMERS = ['Alpina AG', 'Brunner Holz', 'Café Rossi', 'Delta Print', 'Edelweiss Spa', 'Favre Frères']
const CITIES = ['Zurich', 'Bern', 'Basel', 'Geneva', 'Lugano']

function createInvoices(count: number): Invoice[] {
  const random = createRandom(count)
  return Array.from({ length: count }, (_, i) => ({
    id: 10001 + i,
    customer: CUSTOMERS[Math.floor(random() * CUSTOMERS.length)],
    city: CITIES[Math.floor(random() * CITIES.length)],
    due: `${1 + Math.floor(random() * 28)}.${1 + Math.floor(random() * 12)}.2026`,
    amount: 100 + Math.floor(random() * 9000),
    paid: random() < 0.8,
  }))
}

const Row = memo(function Row({ invoice, index, top }: { invoice: Invoice; index: number; top?: number }) {
  return (
    <div
      role="row"
      aria-rowindex={index + 1}
      className="grid h-8 w-full grid-cols-[5rem_2fr_1fr_1fr_1fr_5rem] items-center border-b px-4"
      style={top === undefined ? undefined : { position: 'absolute', top }}
    >
      <span role="cell">{invoice.id}</span>
      <span role="cell">{invoice.customer}</span>
      <span role="cell">{invoice.city}</span>
      <span role="cell">{invoice.due}</span>
      <span role="cell" className="text-right">{formatNumber(invoice.amount)}</span>
      <span role="cell" className={invoice.paid ? 'text-right text-muted-foreground' : 'text-right font-semibold'}>
        {invoice.paid ? 'Paid' : 'Open'}
      </span>
    </div>
  )
})

const AllRows = memo(({ invoices }: { invoices: Invoice[] }) =>
  invoices.map((invoice, i) => <Row key={invoice.id} invoice={invoice} index={i} />),
)

function VisibleRows({ invoices, scrollTop }: { invoices: Invoice[]; scrollTop: number }) {
  const { from, to } = visibleRange(scrollTop, VIEW_HEIGHT, ROW_HEIGHT, invoices.length, EXTRA)
  return (
    <div className="relative" style={{ height: invoices.length * ROW_HEIGHT }}>
      {invoices.slice(from, to).map((invoice, i) => (
        <Row key={invoice.id} invoice={invoice} index={from + i} top={(from + i) * ROW_HEIGHT} />
      ))}
    </div>
  )
}

function Stage({ variant, params, running }: StageProps) {
  const invoices = useMemo(() => createInvoices(params.rows), [params.rows])
  const viewRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState<VariantId | null>(null)
  const [scrollTop, setScrollTop] = useState(0)

  useEffect(() => {
    setOpen(null)
    setScrollTop(0)
  }, [variant, params.rows])

  useScenario(async (ctx) => {
    setOpen(null)
    setScrollTop(0)
    await ctx.begin()

    const start = performance.now()
    flushSync(() => setOpen(ctx.variant))
    ctx.span('Main', start, performance.now(), 'rendering rows')
    await nextPaint()
    const opened = performance.now() - start

    const view = viewRef.current!
    const elements = view.getElementsByTagName('*').length
    const step = (view.scrollHeight - VIEW_HEIGHT) / SCROLL_FRAMES
    for (let i = 1; i <= SCROLL_FRAMES; i++) {
      ctx.signal.throwIfAborted()
      view.scrollTop = i * step
      await nextFrame()
    }
    await ctx.end()
    return { opened, elements }
  })

  return (
    <div className="flex h-full flex-col text-sm" role="table" aria-label="Invoices" aria-rowcount={params.rows}>
      <div className="flex h-11 shrink-0 items-center justify-between border-b px-4">
        <span>{formatNumber(params.rows)} invoices</span>
        <Button variant="outline" size="sm" disabled={running} onClick={() => setOpen(open ? null : variant)}>
          {open ? 'Close table' : 'Open table'}
        </Button>
      </div>
      <div
        ref={viewRef}
        tabIndex={0}
        role="rowgroup"
        className="shrink-0 overflow-y-auto contain-strict"
        style={{ height: VIEW_HEIGHT }}
        onScroll={(event) => open === 'after' && setScrollTop(event.currentTarget.scrollTop)}
      >
        {open === 'before' && <AllRows invoices={invoices} />}
        {open === 'after' && <VisibleRows invoices={invoices} scrollTop={scrollTop} />}
        {!open && <p className="grid h-full place-content-center text-muted-foreground">Open the table to feel the wait, or run the scripted version.</p>}
      </div>
    </div>
  )
}

export const virtualSlide: SlideDef = {
  ...meta,
  question: 'How many rows does the browser need to show at first?',
  problem: 'Only seven invoices fit on screen, but React creates a component for every invoice. The browser then calculates styles and positions for hundreds of thousands of elements.',
  fix: 'Give the scroll area its full height. Render only the visible rows and a few rows above and below them. As you scroll, React replaces rows that leave the screen. The work no longer depends on the length of the list.',
  caveat: 'The browser can find and print only the rows that React renders. Give screen readers the total row count. For very long lists, people often find it easier to use pages or better filters.',
  library: {
    name: 'TanStack Virtual',
    url: 'https://tanstack.com/virtual/latest/docs/api/virtualizer',
    description: 'works out which rows to render and can measure them as their heights change.',
  },
  variants: {
    before: {
      label: 'render every row',
      file: 'invoice-table.tsx',
      code: `
<div className="scroll-area">
  {invoices.map((invoice) => (
    <Row key={invoice.id} invoice={invoice} />
  ))}
</div>`,
    },
    after: {
      label: 'render visible rows',
      file: 'invoice-table.tsx',
      code: `
const from = Math.floor(scrollTop / ROW_HEIGHT) - 8
const to = Math.ceil((scrollTop + viewHeight) / ROW_HEIGHT) + 8

<div className="scroll-area" onScroll={updateScrollTop}>
  <div style={{ height: invoices.length * ROW_HEIGHT }}>
    {invoices.slice(Math.max(0, from), to).map((invoice) => (
      <Row
        key={invoice.id}
        invoice={invoice}
        top={invoice.index * ROW_HEIGHT}
      />
    ))}
  </div>
</div>`,
    },
  },
  Stage,
}
