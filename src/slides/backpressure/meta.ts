import type { SlideMeta } from '@/lib/bench/types'

export const meta: SlideMeta = {
  id: 'backpressure',
  chapter: 'Web Workers',
  title: 'Sending all the batches at once still blocks the page',
  agent: {
    title: 'Bound the number of batches in flight',
    prompt: 'If preparing or posting batches creates a burst of work, apply backpressure. Send a small number, then refill a slot only when a reply arrives. Preserve order by index and stop producing on cancellation or failure. Test the final partial batch. Compare peak outstanding calls, longest frame, time to cancel and throughput. Tune the limit on target devices.',
  },
  params: [{
    id: 'rows', label: 'Import size', initial: 200000,
    options: [50000, 100000, 200000].map((value) => ({ value, label: value.toLocaleString('en') + ' rows' })),
  }],
  metrics: [
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'sending', label: 'Initial posting burst', unit: 'ms', better: 'lower' },
    { key: 'peak', label: 'Peak batches in flight', unit: '', better: 'lower' },
    { key: 'total', label: 'Time to finish', unit: 'ms', better: 'lower' },
  ],
}
