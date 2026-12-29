import { useEffect, useRef, useState } from 'react'
import { median, nextPaint } from '@/lib/bench/frames'
import { sleep } from '@/lib/bench/run'
import { useScenario } from '@/lib/bench/scenario-context'
import type { ScenarioContext, SlideDef, StageProps } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'
import { type Reply, useWorkerClient } from '@/lib/worker-client'
import type { ReportApi } from './report.worker'
import { REGIONS, type Report } from './reports'

const ORDERS = 4_000_000
/** A pointer that only crosses a row is gone before this. */
const INTENT_DELAY = 60
/** The scripted pointer rests on a row for this long, whether it opens the report or not. */
const REST = 260
/** From pressing the button to releasing it, which is when the browser fires a click. */
const PRESS = 80
const OPENED = [2, 0, 4, 1, 3]

interface Job {
  region: number
  reply: Promise<Reply<Report>>
}

function Stage({ variant, running }: StageProps) {
  const worker = useWorkerClient<ReportApi>(() => new Worker(new URL('./report.worker.ts', import.meta.url), { type: 'module' }))
  /** The one report that is calculated ahead. */
  const ahead = useRef<Job | null>(null)
  const timer = useRef(0)
  const wanted = useRef<number | null>(null)
  const recording = useRef<ScenarioContext | null>(null)
  const calculated = useRef<Job[]>([])
  const [pointed, setPointed] = useState<number | null>(null)
  const [report, setReport] = useState<Report | null>(null)
  const [delay, setDelay] = useState<number | null>(null)

  useEffect(() => {
    worker().call('load', ORDERS).catch(() => {}) // Rejects only when the slide unmounts.
    return () => clearTimeout(timer.current)
  }, [])

  const reset = () => {
    clearTimeout(timer.current)
    ahead.current = null
    wanted.current = null
    setReport(null)
    setDelay(null)
  }

  useEffect(reset, [variant])

  /** Starts a report, or returns the one that is ready or under way. */
  const prepare = (region: number): Job => {
    if (ahead.current?.region === region) return ahead.current
    const reply = worker().call('report', region)
    const job = { region, reply }
    reply.then(({ start, end }) => recording.current?.span('Worker', start, end, `report for ${REGIONS[region]}`), () => {})
    calculated.current.push(job)
    ahead.current = job
    return job
  }

  const point = (region: number, active = variant) => {
    clearTimeout(timer.current)
    // The open report needs no preparation.
    if (active === 'after' && region !== wanted.current) timer.current = window.setTimeout(prepare, INTENT_DELAY, region)
  }

  const leave = () => clearTimeout(timer.current)

  const press = (region: number, active = variant) => {
    if (active === 'after') prepare(region)
  }

  /** Resolves to the time until the report was on screen. */
  const open = async (region: number, clickedAt: number) => {
    clearTimeout(timer.current)
    wanted.current = region
    const job = prepare(region)
    // Used up, so that opening it again later shows current figures.
    ahead.current = null
    const { value } = await job.reply
    if (wanted.current !== region) return 0
    setReport(value)
    await nextPaint()
    const took = performance.now() - clickedAt
    setDelay(took)
    return took
  }

  useScenario(async (ctx) => {
    await worker().call('load', ORDERS)
    reset()
    await ctx.begin()
    calculated.current = []
    recording.current = ctx
    try {
      const times: number[] = []
      for (const region of OPENED) {
        const path = Array.from({ length: ctx.params.others }, (_, i) => (region + 1 + i) % REGIONS.length)
        for (const next of [...path, region]) {
          setPointed(next)
          point(next, ctx.variant)
          await sleep(REST, ctx.signal)
          leave()
        }
        press(region, ctx.variant)
        await sleep(PRESS, ctx.signal)
        times.push(await open(region, performance.now()))
      }
      await ctx.end()

      let work = 0
      let opened = 0
      // Each report is opened once, right after its last calculation.
      const used = new Set(OPENED.map((region) => calculated.current.findLast((job) => job.region === region)))
      for (const job of calculated.current) {
        const { start, end } = await job.reply
        work += end - start
        if (used.has(job)) opened += end - start
      }
      return { click: median(times), slowest: Math.max(...times), work, wasted: work - opened }
    } finally {
      clearTimeout(timer.current)
      recording.current = null
      setPointed(null)
    }
  })

  const top = report ? Math.max(...report.months) : 1
  return (
    <div className="flex h-full flex-col px-4 py-3 text-sm">
      <div className="flex justify-between">
        <span>Yearly reports from {formatNumber(ORDERS)} orders</span>
        <span className="text-muted-foreground">{delay !== null && `Click to report ${formatNumber(Math.round(delay))} ms`}</span>
      </div>
      <div className="mt-3 grid min-h-0 flex-1 grid-cols-[9rem_1fr] gap-6">
        <ul>
          {REGIONS.map((name, region) => (
            <li key={name} className="border-b last:border-0">
              <button
                type="button"
                disabled={running}
                aria-current={report?.region === region ? 'true' : undefined}
                onPointerEnter={() => point(region)}
                onPointerLeave={leave}
                onFocus={() => point(region)}
                onBlur={leave}
                onPointerDown={() => press(region)}
                onClick={(event) => void open(region, event.timeStamp).catch(() => {})}
                className={cn(
                  'w-full px-2 py-1.5 text-left -outline-offset-2! hover:bg-muted',
                  pointed === region && 'bg-muted',
                  report?.region === region && 'font-semibold',
                )}
              >
                {name}
              </button>
            </li>
          ))}
        </ul>
        {report ? (
          <div className="flex min-h-0 min-w-0 flex-col">
            <dl className="grid grid-cols-4 gap-4">
              {[
                ['Revenue', `CHF ${formatNumber(report.revenue)}`],
                ['Orders', formatNumber(report.orders)],
                ['Median order', `CHF ${report.medianOrder.toFixed(2)}`],
                ['Returning', `${Math.round(report.returning * 100)}%`],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-base">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 flex min-h-0 flex-1 items-end gap-1.5" role="img" aria-label={`Revenue per month, ${REGIONS[report.region]}`}>
              {report.months.map((revenue, i) => <div key={i} className="flex-1 bg-ring" style={{ height: `${(revenue / top) * 100}%` }} />)}
            </div>
          </div>
        ) : (
          <p className="m-auto text-muted-foreground">Open a report, or run the scripted version.</p>
        )}
      </div>
    </div>
  )
}

export const intentSlide: SlideDef = {
  id: 'prepare-on-intent',
  chapter: 'Ahead of time',
  title: 'Every report opens with a short wait',
  question: 'How much extra work buys a shorter wait after a click?',
  problem: 'Each report in this list is calculated from all orders when someone clicks it. That happens in a worker, so the page stays responsive, but the report still appears late. The pointer was already resting on the row before the click, and that time went unused.',
  fix: 'Start when the pointer rests on a row for a moment, when the row gets focus, or at the latest when the button goes down. The click then picks up a calculation that is finished or well under way. On a touch screen there is no hovering, but the press still gives you a small head start.',
  caveat: 'A wrong guess is wasted work, and it can hold up the right one. Raise the number of other rows to see the bill. Prepare only what has no side effects, never an order or a deletion. Throw the result away if the data may have changed. If you can make the work itself fast enough, do that first.',
  agent: {
    title: 'Start on hover, focus or press',
    prompt: 'If a click starts slow work that only reads data, start it earlier: after the pointer has rested on the control for about 60 ms, on focus, and at the latest on `pointerdown`. Keep the promise and let the click await it, so the work never runs twice. Keep the click handler complete, because keyboards, touch and assistive technology may skip the earlier events. Cancel the delay on `pointerleave` and `blur`. Keep only one prepared result, and discard it once it is used or out of date. Never prepare anything with side effects. Report the time from click to paint together with the share of prepared work that nobody used.',
  },
  variants: {
    before: {
      label: 'calculate after the click',
      file: 'reports.ts',
      code: `
row.onclick = async () => {
  showReport(await calculateInWorker(row.id))
}`,
    },
    after: {
      label: 'calculate on intent',
      file: 'reports.ts',
      code: `
let ahead = null
let timer

function prepare(id) {
  if (ahead?.id !== id) {
    ahead = { id, report: calculateInWorker(id) }
  }
  return ahead.report
}

row.onpointerenter = row.onfocus = () => {
  clearTimeout(timer)
  timer = setTimeout(prepare, 60, row.id)
}
row.onpointerleave = row.onblur = () => clearTimeout(timer)
row.onpointerdown = () => prepare(row.id)

row.onclick = async () => {
  const report = prepare(row.id) // Usually started already.
  ahead = null // Use it once, so it cannot go stale.
  showReport(await report)
}`,
    },
  },
  params: [{
    id: 'others', label: 'Wrong guesses', initial: 1,
    options: [
      { value: 0, label: 'Goes straight to the right row' },
      { value: 1, label: 'Rests on 1 other row first' },
      { value: 3, label: 'Rests on 3 other rows first' },
    ],
  }],
  metrics: [
    { key: 'click', label: 'Click to report', unit: 'ms', better: 'lower' },
    { key: 'slowest', label: 'Slowest click', unit: 'ms', better: 'lower' },
    { key: 'work', label: 'Work in the worker', unit: 'ms', better: 'lower' },
    { key: 'wasted', label: 'Work nobody used', unit: 'ms', better: 'lower' },
  ],
  Stage,
}
