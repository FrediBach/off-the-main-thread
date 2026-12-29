import { meta } from './meta'
import type { SlideDef } from '@/lib/bench/types'
import { useState } from 'react'
import { flushSync } from 'react-dom'
import { nextPaint } from '@/lib/bench/frames'
import { sleep } from '@/lib/bench/run'
import { useScenario } from '@/lib/bench/scenario-context'
import { formatNumber } from '@/lib/format'
import { useWorkerClient } from '@/lib/worker-client'
import type { CountApi } from './count.worker'

const ROWS = 200000
const CHUNK = 5000

function Stage() {
  const worker = useWorkerClient<CountApi>(() => new Worker(new URL('./count.worker.ts', import.meta.url), { type: 'module' }))
  const [query, setQuery] = useState('')
  const [scanned, setScanned] = useState(0)
  const [result, setResult] = useState<number>()
  useScenario(async (ctx) => {
    await worker().call('load', ROWS)
    setQuery('')
    setScanned(0)
    setResult(undefined)
    await ctx.begin()
    let generation = 0
    let wasted = 0
    async function scan(text: string, id: number) {
      let count = 0
      for (let from = 0; from < ROWS; from += CHUNK) {
        ctx.signal.throwIfAborted()
        if (ctx.variant === 'after' && id !== generation) break
        const reply = await worker().call('count', { query: text, from, size: CHUNK })
        ctx.span('Worker', reply.start, reply.end, text)
        count += reply.value
        if (id === 1) wasted += CHUNK
        if (id === generation) setScanned(from + CHUNK)
      }
      if (id === generation) flushSync(() => setResult(count))
    }
    setQuery('wireless')
    const old = scan('wireless', ++generation)
    let edited = 0
    await Promise.all([old, sleep(40, ctx.signal).then(() => {
      edited = performance.now()
      ctx.mark('Input', edited, 'query replaced')
      generation++
      setQuery('wireless speaker')
      setScanned(0)
      setResult(undefined)
    })])
    await scan('wireless speaker', generation)
    await nextPaint()
    return { latency: performance.now() - edited, wasted }
  })
  return (
    <div className="flex h-full flex-col justify-center gap-4 px-6">
      <p className="text-sm text-muted-foreground">Search · {formatNumber(ROWS)} products</p>
      <div className="rounded-sm border p-3 text-lg">{query || 'wireless → wireless speaker'}</div>
      <div className="h-2 bg-grid"><div className="h-full bg-signal" style={{ width: scanned / ROWS * 100 + '%' }} /></div>
      <p>{result === undefined ? formatNumber(scanned) + ' checked' : formatNumber(result) + ' matches'}</p>
    </div>
  )
}

export const cancellationSlide: SlideDef = {
  ...meta,
  question: 'How long does the final query wait behind a discarded one?',
  problem: 'An edit replaces a search after 40 ms. Both versions hide stale replies, but finishing the old scan before starting the next keeps the worker busy with results nobody wants.',
  fix: 'Ask the worker for one block of 5,000 products at a time. After each reply, check the request number. If it changed, stop asking for blocks and start the latest query.',
  caveat: 'Smaller blocks give faster cancellation at the cost of more messages. The obsolete row count includes work already done before the edit. Both versions use the same blocks.',
  variants: {
    before: {
      label: 'discard the reply', file: 'count.ts',
      code: `
async function count(query, id) {
  let hits = 0
  for (const block of blocks)
    hits += await worker.count(query, block)
  if (id === latest) show(hits)
}`,
    },
    after: {
      label: 'stop between blocks', file: 'count.ts',
      code: `
async function count(query, id) {
  let hits = 0
  for (const block of blocks) {
    if (id !== latest) return
    hits += await worker.count(query, block)
  }
  if (id === latest) show(hits)
}`,
    },
  },
  Stage,
}
