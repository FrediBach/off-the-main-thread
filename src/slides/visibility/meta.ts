import type { SlideMeta } from '@/lib/bench/types'

export const meta: SlideMeta = {
  id: 'pause-invisible',
  chapter: 'Memory',
  title: 'The dashboard still redraws charts you cannot see',
  agent: {
    title: 'Pause invisible work',
    prompt: 'Use IntersectionObserver and document visibility to suspend purely visual loops when offscreen or hidden. Keep essential updates running and draw the latest state on return. Cancel animation callbacks, disconnect observers and remove listeners on unmount. Test repeated scrolling, backgrounding and reduced motion. Compare draws, CPU time and the first frame after resume.',
  },
  metrics: [
    { key: 'draws', label: 'Chart draws', unit: '', better: 'lower' },
    { key: 'work', label: 'Time issuing draws', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
  ],
}
