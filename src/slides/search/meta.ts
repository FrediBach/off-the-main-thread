import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const meta: SlideMeta = {
  id: 'search-as-you-type',
  chapter: 'Web Workers',
  title: 'Search as you type swallows keystrokes',
  agent: {
    title: 'Skip outdated requests',
    prompt: 'When every keystroke or drag step triggers heavy work, run it in a worker with at most one job in flight. While it runs, remember only the newest input, and start that when the job ends. Increment a request ID on every edit, including clear. Clear old results, show a pending state for nonempty queries and publish only replies matching the current ID. Do not queue every input, and do not rely on debouncing alone, because it delays every result. Measure the time from key press to paint, and from the last key to the final results.',
  },
  params: [{
    id: 'products', label: 'Catalogue size', initial: 150000,
    options: [50000, 150000, 300000].map((value) => ({ value, label: `${formatNumber(value)} products` })),
  }],
  metrics: [
    { key: 'worstKey', label: 'Worst key delay', unit: 'ms', better: 'lower' },
    { key: 'medianKey', label: 'Median key delay', unit: 'ms', better: 'lower' },
    { key: 'settle', label: 'Last key to results', unit: 'ms', better: 'lower' },
    { key: 'searches', label: 'Searches run', unit: '', better: 'lower' },
  ],
}
