import { useEffect, useRef } from 'react'
import { nextFrame } from '@/lib/bench/frames'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'
import { rgba } from '@/lib/gpu'
import { themeColor } from '@/lib/theme'
import { COLUMNS, type FeedStart, INSTRUMENTS, OPENING_PRICE, type Quote, ROWS, VERSION_SLOT } from './feed'

const DURATION = 3000

/** Shades each instrument by how far its price is from the opening price. */
function drawPrices(context: CanvasRenderingContext2D, prices: Int32Array) {
  const image = context.createImageData(COLUMNS, ROWS)
  const low = rgba(themeColor('muted'))
  const high = rgba(themeColor('heat-high'))
  for (let i = 0; i < INSTRUMENTS; i++) {
    const t = Math.min(1, Math.abs(prices[i] - OPENING_PRICE) / 300)
    for (let c = 0; c < 4; c++) image.data[i * 4 + c] = (low[c] + (high[c] - low[c]) * t) * 255
  }
  context.putImageData(image, 0, 0)
}

function Stage() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const feed = useRef<Worker | null>(null)
  useEffect(() => () => feed.current?.terminate(), [])

  useScenario(async (ctx) => {
    const context = canvasRef.current!.getContext('2d')!
    const isShared = ctx.variant === 'after'
    const shared = isShared ? new SharedArrayBuffer((INSTRUMENTS + 1) * 4) : null
    const prices = shared ? new Int32Array(shared) : new Int32Array(INSTRUMENTS)
    prices.fill(OPENING_PRICE, 0, INSTRUMENTS)
    const snapshot = new Int32Array(INSTRUMENTS)

    let receiving = 0
    let messages = 0
    const onMain = (start: number, label: string) => {
      const end = performance.now()
      receiving += end - start
      ctx.span('Main', start, end, label)
    }

    const worker = (feed.current = new Worker(new URL('./feed.worker.ts', import.meta.url), { type: 'module' }))
    try {
      const start: FeedStart = { instruments: INSTRUMENTS, updatesPerSecond: ctx.params.rate, shared }
      let started = shared !== null
      const firstMessage = new Promise<void>((resolve, reject) => {
        worker.onerror = () => reject(new Error('The feed worker failed.'))
        worker.onmessage = (event: MessageEvent<Quote[]>) => {
          const receivedAt = performance.now()
          const quotes = event.data // Deserialisation happens here.
          for (const quote of quotes) prices[quote.id] = quote.price
          messages++
          onMain(receivedAt, 'unpacking quotes')
          resolve()
        }
      })
      worker.postMessage(start)
      if (started) while (Atomics.load(prices, INSTRUMENTS + VERSION_SLOT) === 0) await nextFrame()
      else await firstMessage
      await ctx.begin()
      receiving = 0
      messages = 0

      let version = -1
      const begin = performance.now()
      while (performance.now() - begin < DURATION) {
        ctx.signal.throwIfAborted()
        if (isShared) {
          const readAt = performance.now()
          const latest = Atomics.load(prices, INSTRUMENTS + VERSION_SLOT)
          if (latest !== version) {
            version = latest
            for (let i = 0; i < INSTRUMENTS; i++) snapshot[i] = Atomics.load(prices, i)
          }
          onMain(readAt, 'reading shared prices')
        }
        drawPrices(context, isShared ? snapshot : prices)
        await nextFrame()
      }
      ctx.end()
    } finally {
      worker.terminate()
      feed.current = null
    }
    return { receiving, messages }
  })

  return (
    <div className="flex h-full flex-col px-4 py-3 text-sm">
      <div className="flex justify-between">
        <span>{formatNumber(INSTRUMENTS)} instruments, one cell each</span>
        <span className="text-muted-foreground">Stronger colour means further from the opening price</span>
      </div>
      <canvas
        ref={canvasRef}
        width={COLUMNS}
        height={ROWS}
        role="img"
        aria-label="Price movement per instrument"
        className="mt-3 min-h-0 w-full flex-1 rounded-sm bg-muted [image-rendering:pixelated]"
      />
    </div>
  )
}

export const sharedSlide: SlideDef = {
  id: 'shared-memory',
  chapter: 'Web Workers',
  title: 'A price feed floods the page with messages',
  problem: 'A worker receives market data and posts the new quotes 250 times a second. The main thread unpacks every object in every message, although the screen can show only the latest price at the next frame. Most of that work is thrown away.',
  fix: 'Keep the prices in a SharedArrayBuffer that both threads can see. The worker overwrites them in place, and the page reads the current values once per frame. No messages, no copies, no garbage.',
  caveat: 'The page has to be cross-origin isolated through two response headers, which can break embeds and third-party scripts. Use Atomics for shared values: each price is safe on its own, but fields that must change together need a lock or a version counter.',
  agent: {
    title: 'Share memory for constant updates',
    prompt: 'Use a `SharedArrayBuffer` only when a worker updates values far more often than the screen can show them, and sending the latest state once per frame is not enough. Write in place with `Atomics.store()` and read once per frame with `Atomics.load()`. Protect fields that must change together with a lock or a version counter. The page needs the headers `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`. They can break embeds and third-party scripts, so list those and ask before you add the headers.',
  },
  variants: {
    before: {
      label: 'post every update',
      file: 'feed.worker.ts and board.ts',
      code: `
// feed.worker.ts
socket.onmessage = ({ data }) => {
  self.postMessage(decode(data)) // [{ id, price, time }, …]
}

// board.ts
worker.onmessage = (event) => {
  for (const quote of event.data) {
    prices[quote.id] = quote.price
  }
}`,
    },
    after: {
      label: 'share the memory',
      file: 'feed.worker.ts and board.ts',
      code: `
// board.ts
const shared = new SharedArrayBuffer(instruments * 4)
const prices = new Int32Array(shared) // in cents
worker.postMessage(shared)

function frame() {
  draw((id) => Atomics.load(prices, id))
  requestAnimationFrame(frame)
}

// feed.worker.ts
for (const { id, price } of decode(data)) {
  Atomics.store(prices, id, price)
}`,
    },
  },
  params: [{
    id: 'rate', label: 'Update rate', initial: 500000,
    options: [100000, 500000, 1500000].map((value) => ({ value, label: `${formatNumber(value)} updates/s` })),
  }],
  metrics: [
    { key: 'receiving', label: 'Main thread receiving', unit: 'ms', better: 'lower' },
    { key: 'messages', label: 'Messages in 3 s', unit: '', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
  ],
  requires: 'shared-memory',
  Stage,
}
