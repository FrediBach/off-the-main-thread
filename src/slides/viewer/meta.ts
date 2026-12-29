import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const meta: SlideMeta = {
  id: 'next-photo',
  chapter: 'Ahead of time',
  title: 'The next photo takes a moment to appear',
  agent: {
    title: 'Get the likely next step ready',
    prompt: 'In a gallery, wizard, calendar or paginated list, prepare the next step once the current one is on screen, and the previous one after that. Keep the work as promises by step, so that a click picks up work that is still running and does not start it again. Limit how many steps are kept, and release what falls out, for example with `close()` on an `ImageBitmap`. Prepare only what has no side effects. Respect `navigator.connection.saveData` where it exists before you load over the network. Measure the time from click to paint at a realistic pace and at a fast one, and report the memory and the steps nobody opened.',
  },
  params: [{
    id: 'look', label: 'Time spent on each photo', initial: 600,
    options: [50, 600, 1500].map((value) => ({ value, label: `Look at each photo for ${formatNumber(value)} ms` })),
  }],
  metrics: [
    { key: 'next', label: 'Click to photo', unit: 'ms', better: 'lower' },
    { key: 'slowest', label: 'Slowest click', unit: 'ms', better: 'lower' },
    { key: 'decoded', label: 'Photos decoded', unit: '', better: 'lower' },
    { key: 'held', label: 'Image memory', unit: 'MB', better: 'lower' },
  ],
}
