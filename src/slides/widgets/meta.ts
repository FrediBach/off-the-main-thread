import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const meta: SlideMeta = {
  id: 'container-queries',
  chapter: 'Modern CSS',
  title: 'Widgets briefly show the wrong layout as you resize',
  agent: {
    title: 'Use container queries for layout',
    prompt: 'If a component measures its own width with `ResizeObserver` only to choose a layout, use `@container` rules instead. Put `container-type: inline-size` on a wrapper, because an element cannot query itself. Then remove the observer and the state. Keep measuring in JavaScript only where the width decides which content is rendered, not how it looks.',
  },
  params: [{
    id: 'widgets', label: 'Number of widgets', initial: 400,
    options: [40, 400, 1200].map((value) => ({ value, label: `${formatNumber(value)} widgets` })),
  }],
  metrics: [
    { key: 'settled', label: 'Resize to correct layout', unit: 'ms', better: 'lower' },
    { key: 'wrong', label: 'Wrong layouts shown', unit: '', better: 'lower' },
    { key: 'renders', label: 'Component renders', unit: '', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
  ],
}
