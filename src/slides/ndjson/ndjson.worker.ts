import { expose } from '@/lib/worker-server'
import { type Booking, createBookings, encodeBookings } from './bookings'
import { LineSplitter } from './lines'
import { respondSlowly } from './network'

/** Time between two updates of the page. */
const INTERVAL = 50
const now = () => performance.timeOrigin + performance.now()

let file = new Uint8Array()
let fileRows = 0
let bookings: Booking[] = []
let revenue = 0
let splitter = new LineSplitter()
let reader: ReadableStreamDefaultReader<Uint8Array<ArrayBuffer>> | null = null

const api = {
  load(rows: number) {
    if (fileRows !== rows) file = encodeBookings(createBookings(rows), 'ndjson')
    fileRows = rows
  },

  request() {
    void reader?.cancel()
    bookings = []
    revenue = 0
    splitter = new LineSplitter()
    reader = respondSlowly(file).body!.getReader()
  },

  /** Reads on for a moment and reports what there is to show. The rows stay here. */
  async next(rows: number) {
    if (!reader) throw new Error('Call request() first.')
    const isFirst = bookings.length === 0
    const until = performance.now() + INTERVAL
    /** When this thread was parsing, not waiting, as absolute times. */
    const work: [number, number][] = []
    let done = false
    while (!done && (bookings.length === 0 || (!isFirst && performance.now() < until))) {
      const chunk = await reader.read()
      const start = now()
      done = chunk.done
      for (const line of chunk.done ? splitter.end() : splitter.push(chunk.value)) {
        const booking: Booking = JSON.parse(line)
        bookings.push(booking)
        revenue += booking.price * booking.nights
      }
      work.push([start, now()])
    }
    return { rows: bookings.slice(0, rows), count: bookings.length, revenue, done, work }
  },
}

export type BookingsApi = typeof api
expose(api)
