import { afterEach, expect, it, vi } from 'vitest'
import { summariseFrames } from './frames'
import { runScenario } from './run'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('sums only excess time across frame gaps', () => {
  expect(summariseFrames([{ start: 0, duration: 70 }, { start: 70, duration: 70 }])).toEqual({ longestFrame: 70, blocked: 40 })
})

it.each([2, 102])('keeps the final frame for a %i ms job without including teardown', async (work) => {
  vi.useFakeTimers()
  vi.stubGlobal('document', new EventTarget())
  let now = 0
  vi.stubGlobal('performance', { now: () => now })
  const callbacks = new Map<number, () => void>()
  let id = 0
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => {
    callbacks.set(++id, fn)
    if (callbacks.size === 1) setTimeout(() => {
      now += 16
      const frame = [...callbacks.values()]
      callbacks.clear()
      frame.forEach((callback) => callback())
    }, 16)
    return id
  })
  vi.stubGlobal('cancelAnimationFrame', (key: number) => callbacks.delete(key))
  vi.stubGlobal('MessageChannel', class {
    port1 = { onmessage: () => {}, close: () => {} }
    port2 = { postMessage: () => this.port1.onmessage() }
  })
  const result = runScenario(async (ctx) => {
    await ctx.begin()
    now += work
    await ctx.end()
    now += 100
  }, 'before', {}, new AbortController().signal)
  await vi.runAllTimersAsync()
  expect((await result).metrics).toMatchObject({ total: work, longestFrame: work + 16 })
})
