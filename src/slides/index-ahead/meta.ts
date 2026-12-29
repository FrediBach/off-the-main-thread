import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const meta: SlideMeta = {
  id: 'index-ahead',
  chapter: 'Ahead of time',
  title: 'The first search on the page is the slow one',
  agent: {
    title: 'Prepare slow first uses while the page is idle',
    prompt: 'Look for work that runs lazily on first use and makes that first use slow, such as building a search index, compiling WebAssembly or loading an editor. First check whether it can be done at build time. If not, start it from `requestIdleCallback` after the page has opened, with a `setTimeout` fallback, and run it in a worker if it takes more than a few milliseconds. Keep the lazy path and let both share one promise, so that early use waits for the running work and never starts it twice. Find out how many visitors use the feature. If few do, start on focus or hover of its control. Measure the first use, and report the work done for visitors who never use it.',
  },
  params: [{
    id: 'articles', label: 'Number of articles', initial: 20000,
    options: [5000, 20000, 60000].map((value) => ({ value, label: `${formatNumber(value)} articles` })),
  }],
  metrics: [
    { key: 'firstKey', label: 'First key to displayed results', unit: 'ms', better: 'lower' },
    { key: 'settle', label: 'Last key to results', unit: 'ms', better: 'lower' },
    { key: 'unused', label: 'Work if nobody searches', unit: 'ms', better: 'lower' },
  ],
}
