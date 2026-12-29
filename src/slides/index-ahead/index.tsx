import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/button'
import { nextPaint } from '@/lib/bench/frames'
import { sleep } from '@/lib/bench/run'
import { useScenario } from '@/lib/bench/scenario-context'
import type { ScenarioContext, SlideDef, StageProps } from '@/lib/bench/types'
import { block } from '@/lib/busy'
import { formatNumber } from '@/lib/format'
import { whenIdle } from '@/lib/idle'
import { useWorkerClient } from '@/lib/worker-client'
import type { SearchResult } from './articles'
import type { HelpApi } from './help.worker'

const TYPED = 'refund app'
const KEY_INTERVAL = 130
/** From opening the page to the first key. */
const FIRST_KEY = 1200
/** Stands in for the work of a page that opens. */
const OPENING = [40, 40, 40]

function Stage({ variant, params, running }: StageProps) {
  const worker = useWorkerClient<HelpApi>(() => new Worker(new URL('./help.worker.ts', import.meta.url), { type: 'module' }))
  /** Goes up each time the page is opened, so that an earlier visit cannot prepare the index of a later one. */
  const visit = useRef(0)
  const latest = useRef('')
  const recording = useRef<ScenarioContext | null>(null)
  const [text, setText] = useState('')
  const [result, setResult] = useState<SearchResult | null>(null)
  const [delay, setDelay] = useState<number | null>(null)

  const open = async (articles: number) => {
    visit.current++
    latest.current = ''
    setText('')
    setResult(null)
    setDelay(null)
    await worker().call('open', articles)
  }

  const prepareWhenIdle = async () => {
    const id = visit.current
    await whenIdle()
    if (id !== visit.current) return 0
    const reply = await worker().call('prepare', undefined)
    recording.current?.span('Worker', reply.start, reply.end, 'building the index')
    return reply.value
  }

  const visitPage = async () => {
    await open(params.articles)
    if (variant === 'after') await prepareWhenIdle()
  }

  useEffect(() => {
    visitPage().catch(() => {}) // Rejects only when the slide unmounts.
  }, [params.articles, variant])

  /** Resolves to the time until the results were on screen. */
  const onKeystroke = async (next: string, pressedAt: number) => {
    latest.current = next
    flushSync(() => setText(next))
    const reply = await worker().call('search', next)
    recording.current?.span('Worker', reply.start, reply.end, `search “${next}”`)
    if (latest.current === next) setResult(reply.value)
    await nextPaint()
    const took = performance.now() - pressedAt
    if (latest.current === next) setDelay(took)
    return took
  }

  useScenario(async (ctx) => {
    await open(ctx.params.articles)
    await ctx.begin()
    recording.current = ctx
    try {
      const opened = performance.now()
      for (const ms of OPENING) {
        const start = performance.now()
        block(ms)
        ctx.span('Main', start, performance.now(), 'opening the page')
        await nextPaint()
      }
      const prepared = ctx.variant === 'after' ? prepareWhenIdle() : Promise.resolve(0)
      prepared.catch(() => {}) // Awaited below, unless the run is aborted first.

      const delays: Promise<number>[] = []
      for (let i = 0; i < TYPED.length; i++) {
        const pressedAt = opened + FIRST_KEY + i * KEY_INTERVAL
        await sleep(Math.max(0, pressedAt - performance.now()), ctx.signal)
        delays.push(onKeystroke(TYPED.slice(0, i + 1), pressedAt))
      }
      const all = await Promise.all(delays)
      return { firstKey: all[0], settle: all[all.length - 1], unused: await prepared }
    } finally {
      recording.current = null
    }
  })

  return (
    <div className="flex h-full flex-col px-4 py-3 text-sm">
      <div className="flex items-center gap-4">
        <input
          type="search"
          aria-label="Search help articles"
          placeholder="Try “cancel subscr”"
          value={text}
          readOnly={running}
          onChange={(event) => void onKeystroke(event.target.value, event.timeStamp).catch(() => {})}
          className="h-9 min-w-0 flex-1 field px-3 text-base -outline-offset-1!"
        />
        <span className="w-44 text-right text-muted-foreground">
          {delay === null ? `${formatNumber(params.articles)} articles` : `Key to results ${formatNumber(Math.round(delay))} ms`}
        </span>
        <Button variant="outline" size="sm" disabled={running} onClick={() => void visitPage().catch(() => {})}>
          Open page again
        </Button>
      </div>
      {text && result ? (
        <>
          <p className="mt-3 text-muted-foreground">{formatNumber(result.found)} articles found</p>
          <ul className="mt-1">
            {result.titles.map((title, i) => <li key={i} className="border-b py-1.5 last:border-0">{title}</li>)}
          </ul>
        </>
      ) : (
        <p className="m-auto text-muted-foreground">{text ? 'Searching…' : 'Type a word. Only the first search after opening the page is slow.'}</p>
      )}
    </div>
  )
}

export const indexAheadSlide: SlideDef = {
  id: 'index-ahead',
  chapter: 'Ahead of time',
  title: 'The first search on the page is the slow one',
  problem: 'A help centre searches its articles in the browser. The index for that is built when it is first needed, which is at the first key. A worker does it, so nothing freezes, but the results have to wait for it. Until then the page sat idle while the visitor was reading.',
  fix: 'Build the index as soon as the page has opened and has nothing urgent left to do. requestIdleCallback() tells you when. The search itself stays the same. If someone types before the index is ready, they wait only for the rest of it.',
  caveat: 'Visitors who never search pay for the index too, in battery and memory. If few of them search, wait for a sign such as focus on the field. If the articles rarely change, build the index when you deploy and send it as a file. Safari may lack requestIdleCallback(), so have a timeout as a fallback. Both versions use the worker here, so the difference is only when the work happens.',
  agent: {
    title: 'Prepare slow first uses while the page is idle',
    prompt: 'Look for work that runs lazily on first use and makes that first use slow, such as building a search index, compiling WebAssembly or loading an editor. First check whether it can be done at build time. If not, start it from `requestIdleCallback` after the page has opened, with a `setTimeout` fallback, and run it in a worker if it takes more than a few milliseconds. Keep the lazy path and let both share one promise, so that early use waits for the running work and never starts it twice. Find out how many visitors use the feature. If few do, start on focus or hover of its control. Measure the first use, and report the work done for visitors who never use it.',
  },
  variants: {
    before: {
      label: 'build the index at the first key',
      file: 'help.worker.ts',
      code: `
let index = null
const getIndex = () => (index ??= buildIndex(articles))

self.onmessage = ({ data }) => {
  // The first search builds the index and waits for it.
  self.postMessage(search(getIndex(), data.query))
}`,
    },
    after: {
      label: 'build the index when idle',
      file: 'help.ts and help.worker.ts',
      code: `
// help.ts
const whenIdle = window.requestIdleCallback
  ?? ((callback) => setTimeout(callback, 200))

whenIdle(() => worker.postMessage({ type: 'prepare' }))

// help.worker.ts
let index = null
const getIndex = () => (index ??= buildIndex(articles))

self.onmessage = ({ data }) => {
  if (data.type === 'prepare') getIndex()
  else self.postMessage(search(getIndex(), data.query))
}`,
    },
  },
  params: [{
    id: 'articles', label: 'Number of articles', initial: 20000,
    options: [5000, 20000, 60000].map((value) => ({ value, label: `${formatNumber(value)} articles` })),
  }],
  metrics: [
    { key: 'firstKey', label: 'First key to results', unit: 'ms', better: 'lower' },
    { key: 'settle', label: 'Last key to results', unit: 'ms', better: 'lower' },
    { key: 'unused', label: 'Work if nobody searches', unit: 'ms', better: 'lower' },
  ],
  Stage,
}
