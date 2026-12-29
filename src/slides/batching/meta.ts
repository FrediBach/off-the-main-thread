import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const meta: SlideMeta = {
  id: 'batching',
  chapter: 'Web Workers',
  title: 'Sending messages takes longer than checking addresses',
  agent: {
    title: 'Batch small messages',
    prompt: 'If a worker gets thousands of small messages, send batches instead. Choose a size that keeps the worker busy for about 5 to 50 ms, so that progress and cancelling still work. Return one typed array per batch and transfer its buffer. Compare the number of messages and the main thread time before and after. When an item takes only microseconds, the messages cost more than the work.',
  },
  params: [{
    id: 'rows', label: 'Import size', initial: 50000,
    options: [20000, 50000, 200000].map((value) => ({ value, label: `${formatNumber(value)} rows` })),
  }],
  metrics: [
    { key: 'total', label: 'Time to finish', unit: 'ms', better: 'lower' },
    { key: 'mainBusy', label: 'Main thread work', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'messages', label: 'Messages', unit: '', better: 'lower' },
  ],
}
