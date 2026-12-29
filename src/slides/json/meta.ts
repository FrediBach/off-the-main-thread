import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const meta: SlideMeta = {
  id: 'worker-results',
  chapter: 'Web Workers',
  title: 'The worker parses the JSON and the page still freezes',
  agent: {
    title: 'Leave the data in the worker',
    prompt: 'Check what your workers post back. Large arrays of objects are rebuilt on the main thread, which can freeze the page although the work ran elsewhere. Keep the data in the worker and offer small async calls for what the screen needs, such as a count or one page of rows. Sort, filter and search there too. Give each request an id and ignore outdated replies. If the page needs every value, transfer typed arrays.',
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
}
