import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const meta: SlideMeta = {
  id: 'scroll-effects',
  chapter: 'Modern CSS',
  title: 'Scroll effects lag behind the scrolling',
  agent: {
    title: 'Drive scroll effects with CSS',
    prompt: 'Replace scroll listeners that only fade, move or scale elements with `animation-timeline: view()` or `scroll()`, and animate only `transform` and `opacity`. Declare `animation-timeline` after the `animation` shorthand, which resets it. Wrap it in `@supports (animation-timeline: view())`, so that content stays visible in other browsers, and turn it off for `prefers-reduced-motion`. Use it for a few elements, not for thousands.',
  },
  params: [{
    id: 'tiles', label: 'Number of photos', initial: 1000,
    options: [120, 1000, 3000].map((value) => ({ value, label: `${formatNumber(value)} photos` })),
  }],
  metrics: [
    { key: 'stuck', label: 'Longest time effects are stuck', unit: 'ms', better: 'lower' },
    { key: 'work', label: 'Main thread work per frame', unit: 'ms', better: 'lower' },
  ],
  requires: 'scroll-timeline',
}
