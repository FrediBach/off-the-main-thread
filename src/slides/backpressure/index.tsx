import { meta } from './meta'
import type { SlideDef } from '@/lib/bench/types'
import { ValidationStage } from '../batching'

export const backpressureSlide: SlideDef = {
  ...meta,
  question: 'Can the same number of messages cause a shorter pause?',
  problem: 'Even with batches of 2,000 addresses, the page copies every batch into the worker queue in one burst. The worker only checks one batch at a time.',
  fix: 'Keep two calls outstanding. Each reply frees a slot for the next batch. Place results at their original positions. This limits how much the page copies in one go.',
  caveat: 'Too small a queue can leave the worker idle. Compare the longest frame and total time. Two slots are a starting point for this workload.',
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
