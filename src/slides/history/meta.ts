import type { SlideMeta } from '@/lib/bench/types'

export const meta: SlideMeta = {
  id: 'retained-history',
  chapter: 'Memory',
  title: 'Each visit leaves another recording in memory',
  agent: {
    title: 'Keep summaries and release old data',
    prompt: 'Repeat an open, use and close cycle and compare heap snapshots after collection. Follow retaining paths to stale caches, detached DOM, listeners, timers, observers and workers. Bound histories by count or bytes, retain summaries where possible and release resources on eviction and unmount. Check back navigation and undo. Distinguish retained memory from allocation churn.',
  },
  metrics: [
    { key: 'retained', label: 'Recording buffers kept', unit: 'MB', better: 'lower' },
    { key: 'buffers', label: 'Full recordings kept', unit: '', better: 'lower' },
  ],
}
