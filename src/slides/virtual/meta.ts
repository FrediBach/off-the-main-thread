import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const meta: SlideMeta = {
  id: 'long-table',
  chapter: 'Main thread',
  title: 'A long table takes ages to open',
  agent: {
    title: 'Render only visible rows',
    prompt: 'If a list or table can grow to thousands of rows, ask whether paging or better filters would serve people better. If it has to stay long, keep the full scroll height but render only the rows in view and a few on either side. Use the virtualisation library the project already has, or suggest one such as TanStack Virtual. Set `aria-rowcount` and `aria-rowindex`, and point out that find in page and printing see only the rendered rows.',
  },
  params: [{
    id: 'rows', label: 'Table length', initial: 20000,
    options: [2000, 20000, 40000].map((value) => ({ value, label: `${formatNumber(value)} rows` })),
  }],
  metrics: [
    { key: 'opened', label: 'Click to table visible', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'elements', label: 'Elements in the page', unit: '', better: 'lower' },
  ],
}
