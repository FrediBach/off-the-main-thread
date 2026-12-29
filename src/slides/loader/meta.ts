import type { SlideMeta } from '@/lib/bench/types'

export const meta: SlideMeta = {
  id: 'loading-animation',
  chapter: 'Modern CSS',
  title: 'The loading animation freezes while the app is loading',
  agent: {
    title: 'Animate on the compositor',
    prompt: 'Write loading indicators and other endless animations as CSS `@keyframes`, not with `requestAnimationFrame`. Animate only `transform` and `opacity`, and replace animated `left`, `top`, `width` or `height` with transforms. Respect `prefers-reduced-motion`. With playback enabled, block the main thread for a second and check whether the animation keeps moving. Report startup time separately and identify what keeps the main thread busy.',
  },
  params: [{
    id: 'blockMs', label: 'How long the app is busy', initial: 500,
    options: [100, 500, 1000].map((value) => ({ value, label: `Busy for ${value.toLocaleString('en')} ms at a time` })),
  }],
  metrics: [
    { key: 'stuck', label: 'Longest time the bar is stuck', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest main thread frame', unit: 'ms', better: 'lower' },
  ],
}
