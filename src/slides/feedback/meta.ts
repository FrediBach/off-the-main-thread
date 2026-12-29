import type { SlideMeta } from '@/lib/bench/types'

export const meta: SlideMeta = {
  id: 'instant-feedback',
  chapter: 'Main thread',
  title: 'The export button feels broken',
  agent: {
    title: 'Paint feedback before unrelated work',
    prompt: 'For a slow interaction, trace input delay, processing and presentation separately. Commit useful feedback immediately. Let the browser paint before starting nonessential work. A resolved promise alone does not yield to rendering. Slice or offload expensive work and allow cancellation. Measure both the next paint and the final correct result. Do not call a scripted button timing INP.',
  },
  metrics: [
    { key: 'feedback', label: 'Request to first feedback', unit: 'ms', better: 'lower' },
    { key: 'total', label: 'Export ready', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
  ],
}
