import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const QUERIES = 12

export const meta: SlideMeta = {
  id: 'semantic-search',
  chapter: 'WebAssembly',
  title: 'Searching by meaning takes longer than a frame',
  agent: {
    title: 'Keep data in WebAssembly memory',
    prompt: 'When many queries run over the same large set of numbers, copy the data into WebAssembly memory once and pass only pointers and lengths for each query. Make one call for the whole search, not one per row. Create typed array views again after the memory grows, because growing detaches the old ones. Beyond a few hundred thousand vectors, propose an index such as HNSW instead of a faster full scan.',
  },
  params: [{
    id: 'articles', label: 'Number of articles', initial: 100000,
    options: [50000, 100000, 200000].map((value) => ({ value, label: `${formatNumber(value)} articles` })),
  }],
  metrics: [
    { key: 'search', label: 'Median search', unit: 'ms', better: 'lower' },
    { key: 'compute', label: `All ${QUERIES} searches`, unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
  ],
}
