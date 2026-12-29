import type { SlideMeta } from '@/lib/bench/types'

export const meta: SlideMeta = {
  id: 'reuse-buffers',
  chapter: 'Memory',
  title: 'Each color preview uses a new image buffer',
  agent: {
    title: 'Reduce allocations in hot loops',
    prompt: 'Profile allocations during repeated frames and check for garbage collection pauses. Reuse owned scratch buffers or ImageData of the right size and overwrite all required values. Avoid reusing data still in flight, cached, transferred or used for undo. Release oversized buffers when the operation ends. Compare bytes allocated, frame times, retained memory and output.',
  },
  metrics: [
    { key: 'bytes', label: 'Pixel buffers allocated', unit: 'MB', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'total', label: 'Time to finish', unit: 'ms', better: 'lower' },
  ],
}
