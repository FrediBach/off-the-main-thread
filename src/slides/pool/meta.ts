import type { SlideMeta } from '@/lib/bench/types'
import { poolSize } from './size'

export const COLUMNS = 12
export const ROWS = 4
export const PHOTOS = COLUMNS * ROWS

// Leave one core for the main thread.
const spareCores = poolSize(PHOTOS, navigator.hardwareConcurrency)
const sizes = [...new Set([2, 4, spareCores].filter((n) => n <= spareCores))].sort((a, b) => a - b)

export const meta: SlideMeta = {
  id: 'worker-pool',
  chapter: 'Web Workers',
  title: 'One worker thumbnails 48 photos one by one',
  agent: {
    title: 'Spread independent items over a pool',
    prompt: 'When a worker handles many independent items one by one, use a pool. Reuse a pool sized to `Math.min(jobs.length, Math.max(1, (navigator.hardwareConcurrency || 4) - 1))`. Let each worker take the next item from a shared queue as soon as it is free, rather than splitting the list up front. Keep results in their original order, make sure one failed item does not stop the rest, and watch memory use when items are large.',
  },
  params: [{
    id: 'workers', label: 'Pool size', initial: spareCores,
    options: sizes.map((value) => ({ value, label: value === spareCores ? `Pool of ${value} (default)` : `Pool of ${value}` })),
  }],
  metrics: [
    { key: 'total', label: 'Time to finish', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
  ],
}
