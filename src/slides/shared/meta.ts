import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const meta: SlideMeta = {
  id: 'shared-memory',
  chapter: 'Web Workers',
  title: 'A price feed floods the page with messages',
  agent: {
    title: 'Share memory for constant updates',
    prompt: 'Benchmark sending the latest state once per frame first. Use a `SharedArrayBuffer` only when a worker updates values far more often than the screen can show them, and sending the latest state once per frame is not enough. Write in place with `Atomics.store()` and read once per frame with `Atomics.load()`. Protect fields that must change together with a lock or a version counter. The page needs the headers `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`. They can break embeds and third-party scripts, so list those and ask before you add the headers.',
  },
  params: [{
    id: 'rate', label: 'Update rate', initial: 500000,
    options: [100000, 500000, 1500000].map((value) => ({ value, label: `${formatNumber(value)} updates/s` })),
  }, {
    id: 'perFrame', label: 'Unoptimised delivery', initial: 0,
    options: [{ value: 0, label: 'Every update' }, { value: 1, label: 'Once per frame' }],
  }],
  metrics: [
    { key: 'receiving', label: 'Main thread receiving', unit: 'ms', better: 'lower' },
    { key: 'messages', label: 'Messages in 3 s', unit: '', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
  ],
  requires: 'shared-memory',
}
