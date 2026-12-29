import { useEffect, useRef, useState } from 'react'
import { nextPaint } from '@/lib/bench/frames'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'
import { useWorkerClient } from '@/lib/worker-client'
import { type Booking, createBookings, encodeBookings } from './bookings'
import type { BookingsApi } from './ndjson.worker'
import { respondSlowly } from './network'

const SHOWN = 6

interface View {
  rows: Booking[]
  count: number
  revenue: number
  done: boolean
}

const EMPTY: View = { rows: [], count: 0, revenue: 0, done: false }

function Stage({ params }: StageProps) {
  const worker = useWorkerClient<BookingsApi>(() => new Worker(new URL('./ndjson.worker.ts', import.meta.url), { type: 'module' }))
  const file = useRef<{ rows: number; bytes: Uint8Array<ArrayBuffer> } | null>(null)
  const [view, setView] = useState<View>(EMPTY)

  useEffect(() => setView(EMPTY), [params.rows])

  useScenario(async (ctx) => {
    const { rows } = ctx.params
    // Making up the server's reply is not timed.
    if (ctx.variant === 'after') await worker().call('load', rows)
    else if (file.current?.rows !== rows) file.current = { rows, bytes: encodeBookings(createBookings(rows), 'json') }
    setView(EMPTY)
    await ctx.begin()
    const start = performance.now()

    if (ctx.variant === 'before') {
      let receivedAt = start
      const response = respondSlowly(file.current!.bytes, () => {
        receivedAt = performance.now()
        ctx.span('Network', start, receivedAt, 'receiving')
      })
      const bookings: Booking[] = await response.json()
      let revenue = 0
      for (const booking of bookings) revenue += booking.price * booking.nights
      ctx.span('Main', receivedAt, performance.now(), 'parsing everything')
      ctx.signal.throwIfAborted()
      setView({ rows: bookings.slice(0, SHOWN), count: bookings.length, revenue, done: true })
      await nextPaint()
      const firstRow = performance.now() - start
      await ctx.end()
      return { firstRow }
    }

    let firstRow = 0
    await worker().call('request', undefined)
    for (let done = false; !done; ) {
      const { value } = await worker().call('next', SHOWN)
      ctx.signal.throwIfAborted()
      for (const [from, to] of value.work) ctx.span('Worker', from - performance.timeOrigin, to - performance.timeOrigin, 'parsing rows')
      if (value.done) ctx.span('Network', start, value.work.at(-1)![0] - performance.timeOrigin, 'receiving')
      setView(value)
      done = value.done
      if (!firstRow) {
        await nextPaint()
        firstRow = performance.now() - start
      }
    }
    await nextPaint()
    await ctx.end()
    return { firstRow }
  })

  return (
    <div className="flex h-full flex-col px-4 py-3 text-sm">
      <div className="flex justify-between gap-4">
        <span>{view.count > 0 ? `${formatNumber(view.count)} bookings${view.done ? '' : ' so far'}` : `${formatNumber(params.rows)} bookings on the server`}</span>
        <span className="text-muted-foreground">{view.count > 0 && `Revenue ${formatNumber(view.revenue)}`}</span>
      </div>
      {view.rows.length > 0 ? (
        <div className="mt-3 min-h-0 overflow-auto">
          <table className="w-full min-w-max">
            <thead className="text-left text-muted-foreground">
              <tr>{['Booking', 'Guest', 'Hotel', 'Arrival', 'Nights'].map((name) => <th key={name} className="pb-1 font-normal">{name}</th>)}</tr>
            </thead>
            <tbody>
              {view.rows.map((row) => (
                <tr key={row.id} className="border-t">
                  <td className="py-1.5">{row.id}</td><td>{row.guest}</td><td>{row.hotel}</td><td>{row.arrival}</td><td>{row.nights}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="m-auto text-muted-foreground">No rows yet</p>
      )}
    </div>
  )
}

export const ndjsonSlide: SlideDef = {
  id: 'streamed-rows',
  chapter: 'Web Workers',
  title: 'The table stays empty until the last row has arrived',
  question: 'Can you see a booking before the download finishes?',
  problem: 'A hotel group loads all its bookings as one JSON array. The first rows arrive after a moment, but response.json() needs the closing bracket before it returns anything. So people look at an empty table for the whole download, and then the main thread parses everything in one go.',
  fix: 'Send one JSON object per line, a format called NDJSON. A worker reads the response as a stream, parses each line as it arrives and sends the page the rows to show and the totals so far.',
  caveat: 'The download does not get faster, and the server has to write rows as it finds them. Compression or a proxy may hold the data back, so check that it really arrives in pieces. An error can occur halfway, after the status 200. For small replies, use response.json(). The network here is imitated: 50 Mbit/s, with the same bookings in both formats.',
  agent: {
    title: 'Show rows while they arrive',
    prompt: 'If a page waits for a large JSON reply before it can show anything, first ask whether it needs all rows, or whether paging or filtering on the server would do. If it does, have the server send NDJSON and read `response.body` as a stream, in a worker if there is a lot to parse. Decode with one `TextDecoder` and `stream: true`, and keep the incomplete last line for the next chunk. Update the page about every 50 ms. At end of stream, flush the decoder, parse any nonempty remainder and send a final update even inside the throttle interval. Handle errors in the middle of the stream, and cancel the reader when the user leaves. Report the time to the first row and the total time separately.',
  },
  variants: {
    before: {
      label: 'wait for the whole reply',
      file: 'bookings.ts',
      code: `
const response = await fetch('/api/bookings')
const bookings = await response.json()

showRows(bookings.slice(0, 50))
showTotal(bookings)`,
    },
    after: {
      label: 'read line by line in a worker',
      file: 'bookings.worker.ts',
      code: `
import { LineSplitter } from './lines'

const response = await fetch('/api/bookings.ndjson')
const reader = response.body.getReader()
const splitter = new LineSplitter()
const rows = []
let count = 0
let revenue = 0
let lastUpdate = -Infinity

while (true) {
  const { done, value } = await reader.read()
  // end() flushes the decoder and returns any last line.
  const lines = done ? splitter.end() : splitter.push(value)
  for (const line of lines) {
    const booking = JSON.parse(line)
    if (rows.length < 50) rows.push(booking)
    count++
    revenue += booking.price * booking.nights
  }

  if (done || (count && performance.now() - lastUpdate >= 50)) {
    self.postMessage({ rows, count, revenue, done })
    lastUpdate = performance.now()
  }
  if (done) break
}`,
    },
  },
  params: [{
    id: 'rows', label: 'Number of bookings', initial: 100000,
    options: [20000, 100000, 200000].map((value) => ({ value, label: `${formatNumber(value)} bookings` })),
  }],
  metrics: [
    { key: 'firstRow', label: 'Time to first row', unit: 'ms', better: 'lower' },
    { key: 'total', label: 'Time to all rows', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
  ],
  Stage,
}
