import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const meta: SlideMeta = {
  id: 'content-visibility',
  chapter: 'Modern CSS',
  title: 'The script that hides off-screen content is the slow part',
  agent: {
    title: 'Skip off-screen rendering with CSS',
    prompt: 'On long pages of mostly static content, do not hide off-screen parts with a script. Set `content-visibility: auto` on blocks of about 20 items, not on every item, and give each block a realistic `contain-intrinsic-size` such as `auto 2000px`. Measure both opening and scrolling. If there are so many DOM nodes that creating them is the cost, render only the visible rows instead.',
  },
  params: [{
    id: 'comments', label: 'Number of comments', initial: 5000,
    options: [1000, 5000, 10000].map((value) => ({ value, label: `${formatNumber(value)} comments` })),
  }],
  metrics: [
    { key: 'opened', label: 'Time to open', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'scrolling', label: 'Work per scroll step', unit: 'ms', better: 'lower' },
  ],
}
