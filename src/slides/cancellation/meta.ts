import type { SlideMeta } from '@/lib/bench/types'

export const meta: SlideMeta = {
  id: 'cancel-obsolete',
  chapter: 'Web Workers',
  title: 'The worker keeps searching after you change the query',
  agent: {
    title: 'Cancel obsolete computation',
    prompt: 'Ignoring stale results can leave the newest query waiting. For expensive replaceable work, give each request a generation, process bounded chunks and let the worker receive cancellation between them, or request one chunk at a time from the page. Invalidate on clear and navigation too. Keep a final generation check before publishing. Abort unshared fetches when possible. Never drop required writes. Compare wasted work and last input to current result.',
  },
  metrics: [
    { key: 'latency', label: 'Last edit to result', unit: 'ms', better: 'lower' },
    { key: 'wasted', label: 'Obsolete rows scanned', unit: '', better: 'lower' },
    { key: 'total', label: 'Time to finish', unit: 'ms', better: 'lower' },
  ],
}
