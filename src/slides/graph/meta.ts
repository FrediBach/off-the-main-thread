import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const BENCH_STEPS = 60

export const meta: SlideMeta = {
  id: 'force-graph',
  chapter: 'WebGPU',
  title: 'A dependency graph takes too long to settle',
  agent: {
    title: 'Simulate on the GPU',
    prompt: 'When every item affects every other, reduce the number of pairs first: try an algorithm such as Barnes-Hut, in a worker. If that is still too slow, move the simulation to a WebGPU compute shader with one run per item. Read from one buffer, write to another, and swap them after each step. Draw directly from the position buffer instead of reading it back. Keep a CPU fallback for browsers without WebGPU.',
  },
  params: [{
    id: 'nodes', label: 'Size of the graph', initial: 10000,
    options: [2000, 5000, 10000].map((value) => ({ value, label: `${formatNumber(value)} nodes` })),
  }],
  metrics: [
    { key: 'step', label: 'Median time per step', unit: 'ms', better: 'lower' },
    { key: 'total', label: `${BENCH_STEPS} steps`, unit: 'ms', better: 'lower' },
    { key: 'main', label: 'Main thread work', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
  ],
  requires: 'webgpu',
}
