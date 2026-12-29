import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { median, nextPaint } from '@/lib/bench/frames'
import { sleep } from '@/lib/bench/run'
import { useScenario } from '@/lib/bench/scenario-context'
import type { ScenarioContext, SlideDef, StageProps } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'
import { useWorkerClient } from '@/lib/worker-client'
import { createCatalogue, search } from './catalogue'
import type { SearchApi } from './search.worker'

const TYPED = 'wireles headphnes'
const KEY_INTERVAL = 110

function Stage({ variant, params, running }: StageProps) {
  const worker = useWorkerClient<SearchApi>(() => new Worker(new URL('./search.worker.ts', import.meta.url), { type: 'module' }))
  const catalogue = useRef<string[]>([])
  const queued = useRef<string | null>(null)
  const loop = useRef<Promise<void> | null>(null)
  const recording = useRef<ScenarioContext | null>(null)
  const searches = useRef(0)
  const [text, setText] = useState('')
  const [results, setResults] = useState<string[]>([])
  const [delay, setDelay] = useState<number | null>(null)

  const load = async (size: number) => {
    if (catalogue.current.length !== size) catalogue.current = createCatalogue(size)
    await worker().call('load', size)
  }

  useEffect(() => {
    load(params.products).catch(() => {}) // Rejects only when the slide unmounts.
  }, [params.products])

  // Only one search is in flight. While it runs, newer queries replace each other in the queue.
  const searchLatest = (query: string) => {
    queued.current = query
    loop.current ??= (async () => {
      try {
        while (queued.current !== null) {
          const next = queued.current
          queued.current = null
          const reply = await worker().call('search', next)
          searches.current++
          recording.current?.span('Worker', reply.start, reply.end, `search “${next}”`)
          setResults(reply.value)
        }
      } finally {
        loop.current = null
      }
    })()
    return loop.current
  }

  /** Handles one keystroke. Resolves to the time until the letter was on screen. */
  const onKeystroke = async (next: string, pressedAt: number, active = variant) => {
    flushSync(() => setText(next))
    if (active === 'before') {
      const start = performance.now()
      const found = search(catalogue.current, next)
      searches.current++
      recording.current?.span('Main', start, performance.now(), `search “${next}”`)
      setResults(found)
    } else searchLatest(next).catch(() => {})
    await nextPaint()
    const took = performance.now() - pressedAt
    setDelay(took)
    return took
  }

  useScenario(async (ctx) => {
    await load(ctx.params.products)
    setText('')
    setResults([])
    setDelay(null)
    searches.current = 0
    await ctx.begin()
    recording.current = ctx
    try {
      const start = performance.now()
      const delays: Promise<number>[] = []
      for (let i = 0; i < TYPED.length; i++) {
        // People keep typing at their own pace, whether or not the page keeps up.
        const pressedAt = start + i * KEY_INTERVAL
        await sleep(Math.max(0, pressedAt - performance.now()), ctx.signal)
        delays.push(onKeystroke(TYPED.slice(0, i + 1), pressedAt, ctx.variant))
      }
      const lastKey = start + (TYPED.length - 1) * KEY_INTERVAL
      const all = await Promise.all(delays)
      await loop.current
      await nextPaint()
      return {
        worstKey: Math.max(...all),
        medianKey: median(all),
        settle: performance.now() - lastKey,
        searches: searches.current,
      }
    } finally {
      recording.current = null
    }
  })

  return (
    <div className="flex h-full flex-col px-4 py-3 text-sm">
      <div className="flex items-center gap-4">
        <input
          type="search"
          aria-label="Search products"
          placeholder="Try “foldble keybord”"
          value={text}
          readOnly={running}
          onChange={(event) => void onKeystroke(event.target.value, event.timeStamp)}
          className="h-9 min-w-0 flex-1 field px-3 text-base -outline-offset-1!"
        />
        <span className="w-44 text-right text-muted-foreground">
          {delay === null ? `${formatNumber(params.products)} products` : `Key to screen ${formatNumber(Math.round(delay))} ms`}
        </span>
      </div>
      {results.length > 0 ? (
        <ul className="mt-2">
          {results.map((name, i) => <li key={i} className="border-b py-1.5 last:border-0">{name}</li>)}
        </ul>
      ) : (
        <p className="m-auto text-muted-foreground">{text ? 'No matches' : 'Type a product name, typos included, or run the scripted version.'}</p>
      )}
    </div>
  )
}

export const searchSlide: SlideDef = {
  id: 'search-as-you-type',
  chapter: 'Web Workers',
  title: 'Search as you type swallows keystrokes',
  problem: 'An electronics shop filters its whole catalogue on each keystroke and forgives typos. One search takes longer than the pause between two keys, so letters show up late and the delay grows with every one typed.',
  fix: 'Search in a worker, with at most one search in flight. While it runs, remember only the newest query. Searches for text the user has already typed past never start.',
  caveat: 'A plain queue in a worker keeps typing smooth but still works through every outdated query. Skipping them is what makes the results catch up. Debouncing helps too, though it delays every search.',
  agent: {
    title: 'Skip outdated requests',
    prompt: 'When every keystroke or drag step triggers heavy work, run it in a worker with at most one job in flight. While it runs, remember only the newest input, and start that when the job ends. Do not queue every input, and do not rely on debouncing alone, because it delays every result. Measure the time from key press to paint, and from the last key to the final results.',
  },
  variants: {
    before: {
      label: 'search on every key',
      file: 'search-box.ts',
      code: `
input.oninput = () => {
  // The typed letter is not painted
  // until this search is done.
  showResults(search(catalogue, input.value))
}`,
    },
    after: {
      label: 'worker, newest query only',
      file: 'search-box.ts',
      code: `
let queued: string | null = null
let busy = false

input.oninput = () => {
  queued = input.value
  if (!busy) searchNext()
}

function searchNext() {
  busy = queued !== null
  if (!busy) return
  worker.postMessage(queued)
  queued = null
}

worker.onmessage = (event) => {
  showResults(event.data)
  searchNext()
}`,
    },
  },
  params: [{
    id: 'products', label: 'Catalogue size', initial: 150000,
    options: [50000, 150000, 300000].map((value) => ({ value, label: `${formatNumber(value)} products` })),
  }],
  metrics: [
    { key: 'worstKey', label: 'Worst key delay', unit: 'ms', better: 'lower' },
    { key: 'medianKey', label: 'Median key delay', unit: 'ms', better: 'lower' },
    { key: 'settle', label: 'Last key to results', unit: 'ms', better: 'lower' },
    { key: 'searches', label: 'Searches run', unit: '', better: 'lower' },
  ],
  Stage,
}
