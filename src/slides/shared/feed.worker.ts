import { createRandom } from '@/lib/random'
import { type FeedStart, OPENING_PRICE, type Quote, VERSION_SLOT } from './feed'

const TICK = 4
const random = createRandom(7)

self.onmessage = ({ data: { instruments, updatesPerSecond, shared, perFrame } }: MessageEvent<FeedStart>) => {
  const prices = new Int32Array(instruments).fill(OPENING_PRICE)
  const view = shared && new Int32Array(shared)
  let last = performance.now()

  if (perFrame && !view) {
    requestAnimationFrame(function publish() {
      self.postMessage(prices)
      requestAnimationFrame(publish)
    })
  }

  setInterval(() => {
    const now = performance.now()
    const count = Math.round((updatesPerSecond * Math.min(now - last, 50)) / 1000)
    last = now
    const quotes: Quote[] = []
    for (let i = 0; i < count; i++) {
      const id = Math.floor(random() * instruments)
      prices[id] += Math.round((random() - 0.5) * 60 + (OPENING_PRICE - prices[id]) * 0.01)
      if (view) Atomics.store(view, id, prices[id])
      else if (!perFrame) quotes.push({ id, price: prices[id], time: now })
    }
    if (view) Atomics.add(view, instruments + VERSION_SLOT, 1)
    else if (!perFrame) self.postMessage(quotes)
  }, TICK)
}
