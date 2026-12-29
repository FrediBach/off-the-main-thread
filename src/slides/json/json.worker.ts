import { expose } from '@/lib/worker-server'
import { type LogEvent, createEvents } from './events'

let events: LogEvent[] = []
const parse = async (file: Blob): Promise<LogEvent[]> => JSON.parse(await file.text())

const api = {
  generate: (count: number) => new Blob([JSON.stringify(createEvents(count))], { type: 'application/json' }),
  parseAll: (file: Blob) => parse(file),
  async open(file: Blob) {
    events = await parse(file)
    return events.length
  },
  page: ({ from, size }: { from: number; size: number }) => events.slice(from, from + size),
}

export type JsonApi = typeof api
expose(api)
