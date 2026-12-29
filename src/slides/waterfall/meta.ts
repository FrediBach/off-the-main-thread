import type { SlideMeta } from '@/lib/bench/types'

export const meta: SlideMeta = {
  id: 'request-waterfall',
  chapter: 'Loading',
  title: 'The dashboard loads one panel at a time',
  agent: {
    title: 'Remove avoidable request waterfalls',
    prompt: 'Find independent reads that start only after a parent renders or an earlier request finishes. Start them together when their inputs are known, bound concurrency and render useful results as they arrive. Share identical in-flight reads with keys scoped to the user, query and permissions. Evict failures, set freshness and invalidation rules and cancel only when all consumers have left. Keep true dependencies sequential. Measure first useful content, completion and request count.',
  },
  metrics: [
    { key: 'total', label: 'All panels visible', unit: 'ms', better: 'lower' },
    { key: 'first', label: 'First panel visible', unit: 'ms', better: 'lower' },
    { key: 'requests', label: 'Requests', unit: '', better: 'lower' },
  ],
}
