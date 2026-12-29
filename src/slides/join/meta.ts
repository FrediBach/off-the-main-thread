import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const meta: SlideMeta = {
  id: 'algorithm-first',
  chapter: 'Main thread',
  title: 'Matching orders to customers takes far too long',
  agent: {
    title: 'Fix the algorithm first',
    prompt: 'Look for `find()`, `filter()`, `includes()` or `indexOf()` inside a loop over another list. Replace it with a `Map` or `Set` built once before the loop. Keep the behaviour for missing and duplicate keys: `find()` returns the first match, a `Map` built from entries keeps the last. Do this before you consider workers, WebAssembly or the GPU. Leave lists of a few dozen items alone.',
  },
  params: [{
    id: 'size', label: 'Number of orders', initial: 20000,
    options: [2000, 20000, 40000].map((value) => ({ value, label: `${formatNumber(value)} orders` })),
  }],
  metrics: [
    { key: 'total', label: 'Time to finish', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'visits', label: 'Customers visited', unit: '', better: 'lower' },
  ],
}
