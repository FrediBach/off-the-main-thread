import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const meta: SlideMeta = {
  id: 'csv-import',
  chapter: 'Web Workers',
  title: 'A CSV import locks up the tab',
  agent: {
    title: 'Move computation to a worker',
    prompt: 'If parsing, checking or summing up data blocks the main thread for more than 50 ms, move the whole step into a module worker. Send the `File` or `Blob` itself and read it there. Post back only the result the page shows, never all parsed rows. Handle worker errors, and keep the computation in its own module so it can be tested without a worker. Report the observed changes in responsiveness and completion time separately. Include a cold start.',
  },
  params: [{
    id: 'rows', label: 'File size', initial: 500000,
    options: [100000, 500000, 1000000].map((value) => ({ value, label: `${formatNumber(value)} rows` })),
  }],
  metrics: [
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'blocked', label: 'Excess frame time over 50 ms', unit: 'ms', better: 'lower' },
    { key: 'total', label: 'Time to finish', unit: 'ms', better: 'lower' },
  ],
}
