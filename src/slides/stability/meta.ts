import type { SlideMeta } from '@/lib/bench/types'

export const meta: SlideMeta = {
  id: 'layout-stability',
  chapter: 'Loading',
  title: 'The link moves just as you reach for it',
  agent: {
    title: 'Reserve space for late content',
    prompt: 'Trace layout shifts across the whole visit. Find what changed above the moving element. Set intrinsic image and video dimensions, reserve realistic responsive space for late panels or embeds and match fallback font metrics. Check small screens, slow loads, empty responses and long translations. Verify CLS and ensure useful content remains accessible.',
  },
  metrics: [
    { key: 'distance', label: 'Link displacement', unit: 'px', better: 'lower' },
    { key: 'shift', label: 'Layout shift score', unit: '', better: 'lower' },
  ],
}
