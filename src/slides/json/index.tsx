import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'
import type { Reply } from '@/lib/worker-client'
import { useWorkerClient } from '@/lib/worker-client'
import type { LogEvent } from './events'
import type { JsonApi } from './json.worker'

const PAGE = 6

interface Loaded {
  count: number
  /** Works the same for the caller, wherever the events live. */
  page(from: number): Promise<LogEvent[]>
}

function Stage({ variant, params, running }: StageProps) {
  const worker = useWorkerClient<JsonApi>(() => new Worker(new URL('./json.worker.ts', import.meta.url), { type: 'module' }))
  const file = useRef<{ count: number; blob: Blob } | null>(null)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [from, setFrom] = useState(0)
  const [rows, setRows] = useState<LogEvent[]>([])
  const [status, setStatus] = useState('Ready to open')

  useEffect(() => {
    setLoaded(null)
    setRows([])
    setStatus('Ready to open')
  }, [variant, params.events])

  const show = async (next: number) => {
    setRows(await loaded!.page(next))
    setFrom(next)
  }

  useScenario(async (ctx) => {
    const count = ctx.params.events
    setLoaded(null)
    setRows([])
    if (file.current?.count !== count) {
      setStatus('Preparing the file (not timed)')
      file.current = { count, blob: (await worker().call('generate', count)).value }
    }
    const { blob } = file.current
    setStatus('Opening…')
    await ctx.begin()

    let receiving = 0
    const receive = <T,>(reply: Reply<T>, label: string): T => {
      receiving += reply.receiveMs
      ctx.span('Worker', reply.start, reply.end, label)
      ctx.span('Main', reply.receivedAt, reply.receivedAt + reply.receiveMs, 'unpacking the reply')
      return reply.value
    }

    let result: Loaded
    let first: LogEvent[]
    if (ctx.variant === 'before') {
      const all = receive(await worker().call('parseAll', blob), 'parsing')
      result = { count: all.length, page: async (start) => all.slice(start, start + PAGE) }
      first = all.slice(0, PAGE)
    } else {
      const total = receive(await worker().call('open', blob), 'parsing')
      result = { count: total, page: async (start) => (await worker().call('page', { from: start, size: PAGE })).value }
      first = receive(await worker().call('page', { from: 0, size: PAGE }), 'reading one page')
    }
    await ctx.end()
    setLoaded(result)
    setRows(first)
    setFrom(0)
    setStatus(`${formatNumber(blob.size / 1e6)} MB opened`)
    return { receiving, copied: ctx.variant === 'before' ? count : first.length }
  })

  return (
    <div className="flex h-full flex-col px-4 py-3 text-sm">
      <div className="flex justify-between">
        <span className="font-medium">events.json</span>
        <span className="text-muted-foreground">{status}</span>
      </div>
      {rows.length > 0 && loaded ? (
        <>
          <div className="mt-2 min-h-0 overflow-auto">
            <table className="w-full min-w-[36rem] table-fixed">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="w-24 pb-1 font-normal">Event</th>
                  <th className="w-28 pb-1 font-normal">Level</th>
                  <th className="pb-1 font-normal">Message</th>
                  <th className="w-32 pb-1 text-right font-normal">Customer</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((event) => (
                  <tr key={event.id} className="border-t">
                    <td className="py-1">{event.id}</td>
                    <td className={event.level === 'info' ? 'py-1 text-muted-foreground' : 'py-1 font-semibold'}>{event.level}</td>
                    <td className="truncate py-1">{event.message}</td>
                    <td className="py-1 text-right">{event.user.country} {event.user.id}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-auto flex flex-wrap items-center justify-between">
            <span className="text-muted-foreground">
              {formatNumber(from + 1)} to {formatNumber(from + rows.length)} of {formatNumber(loaded.count)}
            </span>
            <span className="flex gap-2">
              <Button variant="outline" size="sm" disabled={running || from === 0} onClick={() => void show(from - PAGE).catch(() => {})}>Previous page</Button>
              <Button variant="outline" size="sm" disabled={running || from + PAGE >= loaded.count} onClick={() => void show(from + PAGE).catch(() => {})}>Next page</Button>
            </span>
          </div>
        </>
      ) : (
        <p className="m-auto text-muted-foreground">Run it to open a log with {formatNumber(params.events)} events.</p>
      )}
    </div>
  )
}

export const jsonSlide: SlideDef = {
  id: 'worker-results',
  chapter: 'Web Workers',
  title: 'The worker parses the JSON and the page still freezes',
  question: 'How much data has to cross threads to show six rows?',
  problem: 'A log viewer already parses its huge JSON file in a worker. But then the worker posts all the events back. The browser packs every object on one side and rebuilds it on the other, and the rebuilding happens on the main thread.',
  fix: 'Leave the data in the worker and ask it for what the screen needs. The page gets one page of events at a time. Sorting, filtering and searching move to the worker as well, next to the data.',
  caveat: 'Everything that touches the data becomes asynchronous, so plan for loading states and outdated replies. Objects cannot be transferred like a buffer. If the page really needs all the values, send them as typed arrays.',
  agent: {
    title: 'Leave the data in the worker',
    prompt: 'Check what your workers post back. Large arrays of objects are rebuilt on the main thread, which can freeze the page although the work ran elsewhere. Keep the data in the worker and offer small async calls for what the screen needs, such as a count or one page of rows. Sort, filter and search there too. Give each request an id and ignore outdated replies. If the page needs every value, transfer typed arrays.',
  },
  variants: {
    before: {
      label: 'post all events back',
      file: 'log.ts and json.worker.ts',
      code: `
// json.worker.ts
self.onmessage = async ({ data: file }) => {
  self.postMessage(JSON.parse(await file.text()))
}

// log.ts
worker.onmessage = (event) => {
  // Rebuilds every object before this line continues.
  const events = event.data
  render(events.slice(0, 6))
}`,
    },
    after: {
      label: 'keep them in the worker',
      file: 'log.ts and json.worker.ts',
      code: `
// json.worker.ts
let events = []

const api = {
  async open(file) {
    events = JSON.parse(await file.text())
    return events.length
  },
  page: ({ from, size }) => events.slice(from, from + size),
}

// log.ts, with a small promise wrapper around postMessage
const count = await worker.call('open', file)
render(await worker.call('page', { from: 0, size: 6 }))`,
    },
  },
  params: [{
    id: 'events', label: 'File size', initial: 200000,
    options: [50000, 200000, 400000].map((value) => ({ value, label: `${formatNumber(value)} events` })),
  }],
  metrics: [
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'receiving', label: 'Main thread unpacking', unit: 'ms', better: 'lower' },
    { key: 'total', label: 'First page received', unit: 'ms', better: 'lower' },
    { key: 'copied', label: 'Events copied', unit: '', better: 'lower' },
  ],
  Stage,
}
