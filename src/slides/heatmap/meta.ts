import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const meta: SlideMeta = {
  id: 'heatmap',
  chapter: 'WebGPU',
  title: 'A visitor heatmap cannot follow the time slider',
  agent: {
    title: 'Aggregate on the GPU',
    prompt: 'Consider a WebGPU compute shader when every interaction aggregates hundreds of thousands of items again. Keep the items in GPU buffers, send only the parameters that change, and draw the result without reading it back. Where shader runs write to the same cell, use atomic integers with fixed-point values and check that they cannot overflow. Detect WebGPU and keep a CPU version as a fallback. For a few thousand items, stay on the CPU.',
  },
  params: [{
    id: 'visits', label: 'Number of visits', initial: 300000,
    options: [100000, 300000, 1000000].map((value) => ({ value, label: `${formatNumber(value)} visits` })),
  }],
  metrics: [
    { key: 'update', label: 'Median slider step', unit: 'ms', better: 'lower' },
    { key: 'main', label: 'Main thread work', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
  ],
  requires: 'webgpu',
}
