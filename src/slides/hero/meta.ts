import type { SlideMeta } from '@/lib/bench/types'

export const meta: SlideMeta = {
  id: 'hero-discovery',
  chapter: 'Loading',
  title: 'The main image waits for JavaScript',
  agent: {
    title: 'Discover the LCP image early',
    prompt: 'Identify the actual LCP element. For a late image request, expose src or srcset and sizes in the initial HTML, set dimensions and avoid lazy loading. Use fetchpriority="high" sparingly. Preload only a critical resource that would otherwise be discovered late, matching the request to avoid double downloads. Check LCP subparts and competing requests on a fresh navigation.',
  },
  metrics: [
    { key: 'ready', label: 'Navigation to image ready', unit: 'ms', better: 'lower' },
    { key: 'start', label: 'Image requested', unit: 'ms', better: 'lower' },
    { key: 'lcp', label: 'Frame LCP', unit: 'ms', better: 'lower' },
  ],
}
