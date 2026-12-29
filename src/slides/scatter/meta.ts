import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const meta: SlideMeta = {
  id: 'scatter-plot',
  chapter: 'WebGPU',
  title: 'Zooming a large scatter plot turns into a slideshow',
  agent: {
    title: 'Draw many marks in one call',
    prompt: 'Use 10,000 marks per frame as a starting point for testing Canvas 2D. If drawing misses the frame budget, upload the data to a GPU buffer once and draw it with a single instanced WebGPU call. To pan and zoom, update only a small uniform buffer. Build text and axes as HTML or SVG on top, and plan how hit testing will work. Handle a lost device, and keep a fallback for browsers without WebGPU.',
  },
  params: [{
    id: 'points', label: 'Number of points', initial: 1000000,
    options: [100000, 500000, 1000000].map((value) => ({ value, label: `${formatNumber(value)} points` })),
  }],
  metrics: [
    { key: 'fps', label: 'Frame rate', unit: 'fps', better: 'higher' },
    { key: 'frame', label: 'Median frame', unit: 'ms', better: 'lower' },
    { key: 'main', label: 'Main thread per frame', unit: 'ms', better: 'lower' },
  ],
  requires: 'webgpu',
}
