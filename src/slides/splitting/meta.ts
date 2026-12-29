import type { SlideMeta } from '@/lib/bench/types'

export const meta: SlideMeta = {
  id: 'code-splitting',
  chapter: 'Loading',
  title: 'Why download the editor just to read an article?',
  agent: {
    title: 'Ship less JavaScript at startup',
    prompt: 'Measure the production entry and its static imports, including unused features and third-party scripts. Keep the initial view small. Load optional routes or features with dynamic import(), keeping navigation metadata separate. Start independent code and data together. Handle slow or failed imports and stale deployments. Check cold and warm bytes, parsing, evaluation, LCP and first-use delay before deciding what to preload.',
  },
  metrics: [
    { key: 'initial', label: 'Initial module source', unit: 'KB', better: 'lower' },
    { key: 'opening', label: 'Article ready', unit: 'ms', better: 'lower' },
    { key: 'firstUse', label: 'First edit to ready', unit: 'ms', better: 'lower' },
  ],
}
