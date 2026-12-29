import { expect, it } from 'vitest'
import { feedBatches } from './queue'

it('bounds outstanding calls and covers a final partial batch once', async () => {
  let active = 0
  let peak = 0
  const sent: number[][] = []
  await feedBatches(17, 4, 2, new AbortController().signal, async (from, end) => {
    sent.push([from, end])
    peak = Math.max(peak, ++active)
    await Promise.resolve()
    active--
  })
  expect(peak).toBe(2)
  expect(sent).toEqual([[0, 4], [4, 8], [8, 12], [12, 16], [16, 17]])
})

it('stops refilling after a failed batch', async () => {
  const sent: number[] = []
  await expect(feedBatches(50, 5, 2, new AbortController().signal, async (from) => {
    sent.push(from)
    if (from === 0) throw new Error('worker failed')
  })).rejects.toThrow('worker failed')
  expect(sent).toEqual([0, 5])
})

it('checks cancellation between batches', async () => {
  const controller = new AbortController()
  let sent = 0
  await expect(feedBatches(10, 2, 1, controller.signal, async () => {
    sent++
    controller.abort()
  })).rejects.toMatchObject({ name: 'AbortError' })
  expect(sent).toBe(1)
})
