import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const meta: SlideMeta = {
  id: 'streamed-rows',
  chapter: 'Web Workers',
  title: 'The table stays empty until the last row has arrived',
  agent: {
    title: 'Show rows while they arrive',
    prompt: 'If a page waits for a large JSON reply before it can show anything, first ask whether it needs all rows, or whether paging or filtering on the server would do. If it does, have the server send NDJSON and read `response.body` as a stream, in a worker if there is a lot to parse. Decode with one `TextDecoder` and `stream: true`, and keep the incomplete last line for the next chunk. Update the page about every 50 ms. At end of stream, flush the decoder, parse any nonempty remainder and send a final update even inside the throttle interval. Handle errors in the middle of the stream, and cancel the reader when the user leaves. Report the time to the first row and the total time separately.',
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
}
