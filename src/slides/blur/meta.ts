import type { SlideMeta } from '@/lib/bench/types'

export const meta: SlideMeta = {
  id: 'photo-filter',
  chapter: 'WebAssembly',
  title: 'The blur slider lags behind the pointer',
  agent: {
    title: 'Use SIMD for long numeric loops',
    prompt: 'Consider WebAssembly with SIMD for hot loops over large numeric arrays, such as image or audio processing. First give the JavaScript version typed arrays and a loop without allocations, and measure that. Without SIMD, do not expect WebAssembly to win. Keep the JavaScript version as a reference and test that both agree within a small tolerance. If one call takes longer than a frame, run it in a worker.',
  },
  params: [{
    id: 'width', label: 'Photo size', initial: 1400,
    options: [{ value: 1000, label: '1000 × 500 px' }, { value: 1400, label: '1400 × 700 px' }, { value: 2000, label: '2000 × 1000 px' }],
  }],
  metrics: [
    { key: 'blur', label: 'Median time per step', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'total', label: 'Whole drag', unit: 'ms', better: 'lower' },
  ],
}
