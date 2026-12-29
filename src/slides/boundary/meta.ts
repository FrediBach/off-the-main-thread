import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const meta: SlideMeta = {
  id: 'wasm-boundary',
  chapter: 'WebAssembly',
  title: 'Moving a check to WebAssembly did not make it faster',
  agent: {
    title: 'Cross into WebAssembly once',
    prompt: 'If a WebAssembly port is no faster, check how the data gets in and out before you tune the function itself. Look for strings that are encoded, or small copies that are made, for each item. Copy the original bytes across once and let a single call loop over all items. If the data exists only as JavaScript strings, include the encoding in your measurements. If the work per item is tiny as well, plain JavaScript is probably the better choice.',
  },
  params: [{
    id: 'codes', label: 'File size', initial: 1000000,
    options: [200000, 1000000, 2000000].map((value) => ({ value, label: `${formatNumber(value)} barcodes` })),
  }],
  metrics: [
    { key: 'check', label: 'Time to check', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'copies', label: 'Copies into WASM', unit: '', better: 'lower' },
  ],
}
