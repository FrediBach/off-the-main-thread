import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { measureFrameWork, median } from '@/lib/bench/frames'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps } from '@/lib/bench/types'
import { formatMetric, formatNumber } from '@/lib/format'
import { DAYS, type RangeSummary, createSales, revenuePerWeek, runningTotals, sumByFilter, sumByTotals } from './sales'

const STEPS = 40
const DRAG_FROM = 30
/** The end of the range is dragged out to December and part of the way back. */
const DRAG = Array.from({ length: STEPS }, (_, i) => Math.round(200 + 160 * Math.sin((i / STEPS) * 2.4)))

const dayLabel = (day: number) =>
  new Date(Date.UTC(2026, 0, 1 + day)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

/** Does not depend on the range. */
const WeekBars = memo(function WeekBars({ weeks }: { weeks: number[] }) {
  const top = Math.max(...weeks)
  return (
    <div className="flex h-full items-end">
      {weeks.map((revenue, i) => {
        const days = Math.min(7, DAYS - i * 7)
        return (
          <div
            key={i}
            title={`${dayLabel(i * 7)} · CHF ${(revenue / 100).toFixed(2)}`}
            className={days < 7 ? 'bg-signal' : 'border-r border-background bg-ring'}
            style={{ width: `${(days / DAYS) * 100}%`, height: `${(revenue / top) * 100}%` }}
          />
        )
      })}
    </div>
  )
})

interface Range {
  from: number
  to: number
}

function Stage({ variant, params, running }: StageProps) {
  const sales = useMemo(() => createSales(params.sales), [params.sales])
  const weeks = useMemo(() => revenuePerWeek(sales), [sales])
  const totals = useRef<{ of: typeof sales; values: Float64Array } | null>(null)
  const [range, setRange] = useState<Range>({ from: 90, to: 181 })
  const [answer, setAnswer] = useState<(RangeSummary & { took: number }) | null>(null)

  const prepare = () => {
    totals.current = { of: sales, values: runningTotals(sales) }
    return totals.current
  }

  useEffect(() => {
    if (variant === 'after') prepare()
  }, [sales, variant])

  const select = (next: Range, active = variant) => {
    const start = performance.now()
    let summary: RangeSummary
    if (active === 'before') summary = sumByFilter(sales, next.from, next.to)
    else {
      const { values } = totals.current?.of === sales ? totals.current : prepare()
      summary = sumByTotals(sales, values, next.from, next.to)
    }
    const took = performance.now() - start
    flushSync(() => {
      setRange(next)
      setAnswer({ ...summary, took })
    })
  }

  useScenario(async (ctx) => {
    totals.current = null
    flushSync(() => {
      setRange({ from: DRAG_FROM, to: DRAG[0] })
      setAnswer(null)
    })
    await ctx.begin()
    let ahead = 0
    if (ctx.variant === 'after') {
      const start = performance.now()
      prepare()
      ahead = performance.now() - start
      ctx.span('Main', start, start + ahead, 'adding up the running totals')
    }
    const times: number[] = []
    for (const to of DRAG) {
      ctx.signal.throwIfAborted()
      const { start, end } = await measureFrameWork(() => select({ from: DRAG_FROM, to }, ctx.variant))
      times.push(end - start)
      ctx.span('Main', start, end, 'updating the range')
    }
    await ctx.end()
    return { step: median(times), ahead, work: times.reduce((sum, time) => sum + time, ahead) }
  })

  const slider = (edge: keyof Range, label: string) => (
    <label className="flex items-center gap-3">
      <span className="w-10">{label}</span>
      <input
        type="range"
        min={0}
        max={DAYS}
        value={range[edge]}
        aria-valuetext={dayLabel(range[edge])}
        disabled={running}
        onChange={(event) => {
          const day = Number(event.target.value)
          select(edge === 'from' ? { from: Math.min(day, range.to - 1), to: range.to } : { from: range.from, to: Math.max(day, range.from + 1) })
        }}
        className="min-w-0 flex-1 accent-foreground"
      />
      <span className="w-14 text-right text-muted-foreground">{dayLabel(range[edge])}</span>
    </label>
  )

  return (
    <div className="flex h-full flex-col px-4 py-3 text-sm">
      <div className="flex justify-between">
        <span>{formatNumber(params.sales)} sales in 2026, revenue per week (last bar covers 31 Dec only)</span>
        <span className="text-muted-foreground">{answer && `Adding up took ${formatMetric(answer.took, 'ms')}`}</span>
      </div>
      <div className="mt-2 text-2xl leading-8 tracking-tight">
        {answer ? `CHF ${formatNumber(Math.round(answer.revenue / 100))}` : 'Drag a slider'}
        <span className="ml-3 text-sm tracking-normal text-muted-foreground">
          {answer && `${formatNumber(answer.sales)} sales, CHF ${(answer.revenue / 100 / Math.max(1, answer.sales)).toFixed(2)} on average`}
        </span>
      </div>
      {/* As wide as the tracks of the sliders below it. */}
      <div className="relative mt-2 mr-17 mb-2 ml-13 min-h-0 flex-1" role="img" aria-label="Revenue per week, final bar covers 31 December only">
        <WeekBars weeks={weeks} />
        <div
          className="absolute inset-y-0 border-x border-signal bg-signal/25"
          style={{ left: `${(range.from / DAYS) * 100}%`, width: `${((range.to - range.from) / DAYS) * 100}%` }}
        />
      </div>
      {slider('from', 'From')}
      {slider('to', 'To')}
    </div>
  )
}

export const totalsSlide: SlideDef = {
  id: 'running-totals',
  chapter: 'Ahead of time',
  title: 'Dragging a date range adds up the same sales again and again',
  question: 'How much work up front saves time on every drag?',
  problem: 'A sales dashboard shows the revenue for a range of dates. Each step of the slider filters the whole year and adds up what is left. The next step changes the range by a day and starts from zero, so the slider lags behind the pointer.',
  fix: 'Go through the sales once and store the running total after each one. The revenue of any range is then the total at its end minus the total at its start. Two binary searches find those positions. That single pass prepares the answer to every range, so there is nothing to guess.',
  caveat: 'It works for sums, counts and averages, but not for medians or for the highest value. The sales have to be sorted, a late or corrected one changes every total after it, and the totals take 8 bytes per sale. If people look at one range and leave, a simple loop is enough.',
  agent: {
    title: 'Prepare totals for repeated range queries',
    prompt: 'If a slider, brush or date picker sums the same rows again for each change, sort the rows once and build an array of running totals. Answer each range by subtracting two entries, and find the positions with a binary search. Use whole numbers such as cents, because adding many fractions collects rounding errors. This works for sums, counts and averages. For minimum, maximum or median, choose another structure and say so. Rebuild the totals when the rows change. Report the time and memory for preparing them next to the time saved per step.',
  },
  variants: {
    before: {
      label: 'filter and add up at each step',
      file: 'revenue.ts',
      code: `
slider.oninput = () => {
  const { from, to } = selectedRange()

  // Reads every sale of the year.
  const inRange = sales.filter(
    (sale) => sale.time >= from && sale.time < to,
  )
  showRevenue(inRange.reduce((sum, sale) => sum + sale.amount, 0))
}`,
    },
    after: {
      label: 'subtract two running totals',
      file: 'revenue.ts',
      code: `
// Once, when the sales have loaded. They are sorted by time.
const totals = new Float64Array(sales.length + 1)
sales.forEach((sale, i) => {
  totals[i + 1] = totals[i] + sale.amount
})

slider.oninput = () => {
  const { from, to } = selectedRange()

  // Binary search: about 20 steps for two million sales.
  const start = firstSaleFrom(sales, from)
  const end = firstSaleFrom(sales, to)
  showRevenue(totals[end] - totals[start])
}`,
    },
  },
  params: [{
    id: 'sales', label: 'Number of sales', initial: 2000000,
    options: [200000, 1000000, 2000000].map((value) => ({ value, label: `${formatNumber(value)} sales` })),
  }],
  metrics: [
    { key: 'step', label: 'Work per drag step', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'ahead', label: 'Work done ahead', unit: 'ms', better: 'lower' },
    { key: 'work', label: 'Work in total', unit: 'ms', better: 'lower' },
  ],
  Stage,
}
