import { expect, it } from 'vitest'
import { appendRun, medianMetric } from './results'
import type { RunResult } from './types'

it('preserves nine samples but only the latest timeline, without mutating earlier snapshots', () => {
  let history: RunResult[] = []
  for (let i = 1; i <= 12; i++) {
    const run: RunResult = {
      duration: i, variant: 'before', metrics: { total: i },
      spans: [{ lane: 'Main', start: 0, end: i }], frames: [{ start: 0, duration: i }],
    }
    const previous = history.at(-1)
    history = appendRun(history, run)
    if (previous) expect(previous.spans).toHaveLength(1)
  }
  expect(history).toHaveLength(9)
  expect(medianMetric(history, 'total')).toBe(8)
  expect(history.flatMap((r) => r.frames)).toEqual([{ start: 0, duration: 12 }])
  expect(history.flatMap((r) => r.spans)).toEqual([{ lane: 'Main', start: 0, end: 12 }])
})
