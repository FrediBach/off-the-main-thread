import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const meta: SlideMeta = {
  id: 'css-variable-scope',
  chapter: 'Modern CSS',
  title: 'Moving the spotlight changes styles across the page',
  agent: {
    title: 'Scope CSS variables that change often',
    prompt: 'If a script updates a CSS custom property on every pointer move, scroll or frame, check where it is set. On `:root`, `body` or a large container, each change restyles all descendants, because custom properties are inherited. Set it on the element that uses it instead. If a container has to carry it, register it with `@property` and `inherits: false`, and confirm that no descendant reads it. Leave theme variables on `:root`. Compare the “Recalculate style” time and the number of affected elements in a trace.',
  },
  params: [{
    id: 'elements', label: 'Size of the page', initial: 10000,
    options: [2000, 10000, 30000].map((value) => ({ value, label: `${formatNumber(value)} elements` })),
  }],
  metrics: [
    { key: 'work', label: 'Work per move', unit: 'ms', better: 'lower' },
    { key: 'slowest', label: 'Slowest move', unit: 'ms', better: 'lower' },
    { key: 'inheriting', label: 'Elements that get the value', unit: '', better: 'lower' },
  ],
}
