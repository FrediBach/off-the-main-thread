import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const meta: SlideMeta = {
  id: 'state-placement',
  chapter: 'Main thread',
  title: 'Each keystroke makes React render the whole page',
  agent: {
    title: 'Keep state close to where it is used',
    prompt: 'If typing or toggling is slow in a React app, record which components render, using the React DevTools profiler. Move state down to the smallest component that needs it, or pass the unaffected parts in as `children`, before you add `memo`. If an expensive part does depend on the value, give it the result of `useDeferredValue` and wrap it in `memo`, as deferring has no effect otherwise. Check whether the React Compiler is on, because it already memoises. Compare the number of renders and the time from key press to paint.',
  },
  params: [{
    id: 'people', label: 'Number of people', initial: 1000,
    options: [250, 1000, 3000].map((value) => ({ value, label: `${formatNumber(value)} people` })),
  }],
  metrics: [
    { key: 'work', label: 'Rendering before the letter', unit: 'ms', better: 'lower' },
    { key: 'worstKey', label: 'Slowest key to screen', unit: 'ms', better: 'lower' },
    { key: 'settle', label: 'Last key to final list', unit: 'ms', better: 'lower' },
    { key: 'renders', label: 'Component renders', unit: '', better: 'lower' },
  ],
}
