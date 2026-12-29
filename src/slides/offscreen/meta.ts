import type { SlideMeta } from '@/lib/bench/types'

export const meta: SlideMeta = {
  id: 'offscreen-canvas',
  chapter: 'Web Workers',
  title: 'The live chart stutters whenever the app is busy',
  agent: {
    title: 'Draw in a worker',
    prompt: 'If a canvas has to keep moving while the main thread is busy, pass it to a worker with `transferControlToOffscreen()` and run the `requestAnimationFrame` loop there. This works only once per canvas and only before it has a context, so guard against effects that run twice, as in React Strict Mode. Forward sizes, device pixel ratio, pointer events and theme changes. The page itself stays as busy as before, so report the cause of that too.',
  },
  params: [{
    id: 'blockMs', label: 'How long the app is busy', initial: 200,
    options: [80, 200, 400].map((value) => ({ value, label: `App busy for ${value} ms at a time` })),
  }],
  metrics: [
    { key: 'chartFreeze', label: 'Longest chart freeze', unit: 'ms', better: 'lower' },
    { key: 'chartFps', label: 'Chart frame rate', unit: 'fps', better: 'higher' },
    { key: 'longestFrame', label: 'Longest main frame', unit: 'ms', better: 'lower' },
  ],
}
