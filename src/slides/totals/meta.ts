import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const meta: SlideMeta = {
  id: 'running-totals',
  chapter: 'Ahead of time',
  title: 'Dragging a date range adds up the same sales again and again',
  agent: {
    title: 'Prepare totals for repeated range queries',
    prompt: 'If a slider, brush or date picker sums the same rows again for each change, sort the rows once and build an array of running totals. Answer each range by subtracting two entries, and find the positions with a binary search. Use whole numbers such as cents, because adding many fractions collects rounding errors. This works for sums, counts and averages. For minimum, maximum or median, choose another structure and say so. Rebuild the totals when the rows change. Report the time and memory for preparing them next to the time saved per step.',
  },
  params: [{
    id: 'sales', label: 'Number of sales', initial: 2000000,
    options: [200000, 1000000, 2000000].map((value) => ({ value, label: `${formatNumber(value)} sales` })),
  }],
  metrics: [
    { key: 'step', label: 'Work per drag step', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'ahead', label: 'Work done ahead', unit: 'ms', better: 'lower' },
    { key: 'work', label: 'Work in total', unit: 'ms', better: 'lower' },
  ],
}
