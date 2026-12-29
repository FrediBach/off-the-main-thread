import { meta } from './meta'
import type { SlideDef } from '@/lib/bench/types'
import { ValidationStage } from '../batching'

export const backpressureSlide: SlideDef = {
  ...meta,
  question: 'Can you shorten the pause without sending fewer messages?',
  problem: 'The page splits addresses into batches of 2,000 but copies them all into the worker queue at once. The worker processes one batch at a time.',
  fix: 'Send two batches to start. Each time the worker replies, send the next batch. This limits how much data the page copies at once. Put each result back in its original position.',
  caveat: 'If the queue is too short, the worker can sit idle. Start with two slots for this example. Compare the longest frame and the total time.',
  library: {
    name: 'p-limit',
    url: 'https://github.com/sindresorhus/p-limit',
    description: 'can keep just two batches in flight. Wrap the worker call in a function that returns a promise and resolves when the worker replies.',
  },
  variants: {
    before: {
      label: 'post every batch', file: 'import.ts',
      code: `
await Promise.all(batches.map(async (rows, i) => {
  showAt(i, await validate(rows))
}))`,
    },
    after: {
      label: 'two batches in flight', file: 'import.ts',
      code: `
let next = 0
async function feed() {
  while (next < batches.length) {
    signal.throwIfAborted()
    const i = next++
    showAt(i, await validate(batches[i]))
  }
}
await Promise.all([feed(), feed()])`,
    },
  },
  Stage: (props) => <ValidationStage {...props} compareQueue />,
}
