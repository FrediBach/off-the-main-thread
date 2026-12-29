import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const meta: SlideMeta = {
  id: 'layout-thrashing',
  chapter: 'Main thread',
  title: 'A wall of cards stutters when the window is resized',
  agent: {
    title: 'Batch layout reads and writes',
    prompt: 'Look for loops that change styles or the DOM and then read `offsetHeight`, `getBoundingClientRect()`, `scrollTop` or `getComputedStyle()`. Check first whether grid, flexbox or columns can replace the script. If not, split the loop into phases: all writes that affect size, then all reads, then all position writes. Confirm in a performance trace that the repeated forced reflows are gone.',
  },
  params: [{
    id: 'cards', label: 'Number of cards', initial: 1000,
    options: [300, 1000, 2000].map((value) => ({ value, label: `${formatNumber(value)} cards` })),
  }],
  metrics: [
    { key: 'step', label: 'Median resize step', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'layouts', label: 'Estimated layouts per step', unit: '', better: 'lower' },
  ],
}
