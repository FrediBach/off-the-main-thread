import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const meta: SlideMeta = {
  id: 'streaming-answer',
  chapter: 'Main thread',
  title: 'A chat answer gets slower the longer it gets',
  agent: {
    title: 'Render streamed text in blocks',
    prompt: 'If text arrives in small pieces, as from a language model, do not parse and render all of it for each piece. Collect the pieces and update at most once per `requestAnimationFrame`. Split the text into finished blocks and one open block, memoise the finished ones and parse only the open one. Take care with code fences, which may contain blank lines, and with chunks that end in the middle of a line. Once the stream ends, parse everything a last time if links or footnotes can refer back. Test that the result equals a full parse.',
  },
  params: [{
    id: 'length', label: 'Length of the answer so far', initial: 40000,
    options: [4000, 40000, 100000].map((value) => ({ value, label: `${formatNumber(value)} characters so far` })),
  }],
  metrics: [
    { key: 'work', label: 'Parse and render', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'parsed', label: 'Characters parsed', unit: '', better: 'lower' },
  ],
}
