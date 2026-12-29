import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const meta: SlideMeta = {
  id: 'yielding',
  chapter: 'Main thread',
  title: 'Highlighting search matches freezes the page',
  agent: {
    title: 'Slice long DOM work',
    prompt: 'When a loop over many DOM nodes runs for more than 50 ms and cannot move to a worker, make it async and cut it into slices of about 10 ms. Between slices, await `requestAnimationFrame` and then `scheduler.yield()`, with a `setTimeout` fallback for browsers without it. Make the job cancellable, so that a new one never runs alongside an old one, and handle the half-finished state in the interface. Report whether total time increased, decreased or stayed similar.',
  },
  params: [{
    id: 'lines', label: 'Transcript length', initial: 20000,
    options: [5000, 20000, 40000].map((value) => ({ value, label: `${formatNumber(value)} messages` })),
  }],
  metrics: [
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'blocked', label: 'Excess frame time over 50 ms', unit: 'ms', better: 'lower' },
    { key: 'total', label: 'Time to finish', unit: 'ms', better: 'lower' },
  ],
}
