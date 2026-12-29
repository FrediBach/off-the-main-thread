import { useEffect, useRef, useState } from 'react'
import { nextFrame } from '@/lib/bench/frames'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'
import { rgba } from '@/lib/gpu'
import { themeColor, useIsDark } from '@/lib/theme'
import { useWorkerClient } from '@/lib/worker-client'
import { type Address, createAddresses } from './addresses'
import type { ValidateApi } from './validate.worker'

const COLUMNS = 320
const BATCH = 2000

/** A colour as one little-endian RGBA pixel. */
const packed = (hex: string) => new Uint32Array(Uint8ClampedArray.from(rgba(hex), (c) => c * 255).buffer)[0]

function Stage({ params }: StageProps) {
  const worker = useWorkerClient<ValidateApi>(() => new Worker(new URL('./validate.worker.ts', import.meta.url), { type: 'module' }))
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const addresses = useRef<Address[]>([])
  const [summary, setSummary] = useState<string | null>(null)
  const dark = useIsDark()
  const gridRows = Math.ceil(params.rows / COLUMNS)

  useEffect(() => {
    setSummary(null)
  }, [dark, params.rows]) // Both clear the canvas.

  useScenario(async (ctx) => {
    if (addresses.current.length !== ctx.params.rows) addresses.current = createAddresses(ctx.params.rows)
    const rows = addresses.current
    const context = canvasRef.current!.getContext('2d')!
    context.clearRect(0, 0, COLUMNS, gridRows)
    setSummary(null)
    await worker().call('ping', null)
    await ctx.begin()

    let invalid = 0
    let messages = 0
    let mainBusy = 0
    const onMain = (start: number, label: string) => {
      const end = performance.now()
      mainBusy += end - start
      ctx.span('Main', start, end, label)
    }
    const image = context.createImageData(COLUMNS, gridRows)
    const dots = new Uint32Array(image.data.buffer)
    const [good, bad] = [packed(themeColor('heat-low')), packed(themeColor('foreground'))]
    const mark = (index: number, errors: number) => {
      if (errors) invalid++
      dots[index] = errors ? bad : good
    }
    // Paint once per frame. Drawing in every reply would make the first version look worse than it is.
    let painting = true
    void (async () => {
      while (painting) {
        context.putImageData(image, 0, 0)
        await nextFrame()
      }
    })()

    const start = performance.now()
    const calls: Promise<void>[] = []
    if (ctx.variant === 'before') {
      rows.forEach((row, i) => {
        messages += 2
        calls.push(
          worker().call('validateOne', row).then((reply) => {
            mark(i, reply.value)
            ctx.span('Worker', reply.start, reply.end, 'validating')
            onMain(reply.receivedAt, 'handling replies')
          }),
        )
      })
    } else {
      for (let from = 0; from < rows.length; from += BATCH) {
        messages += 2
        calls.push(
          worker().call('validateMany', rows.slice(from, from + BATCH)).then((reply) => {
            reply.value.forEach((errors, i) => mark(from + i, errors))
            ctx.span('Worker', reply.start, reply.end, 'validating')
            onMain(reply.receivedAt, 'handling replies')
          }),
        )
      }
    }
    onMain(start, 'sending')
    try {
      await Promise.all(calls)
      await ctx.end()
    } finally {
      painting = false
    }
    context.putImageData(image, 0, 0)
    setSummary(`${formatNumber(invalid)} rows need attention`)
    return { messages, mainBusy }
  })

  return (
    <div className="flex h-full flex-col px-4 py-3 text-sm">
      <div className="flex justify-between">
        <span>{formatNumber(params.rows)} imported addresses, one dot each</span>
        <span className="text-muted-foreground">{summary ?? 'Bright dots will mark invalid rows'}</span>
      </div>
      <canvas
        key={`${params.rows}-${dark}`}
        ref={canvasRef}
        width={COLUMNS}
        height={gridRows}
        role="img"
        aria-label="Validation result per row"
        className="mt-3 min-h-0 w-full flex-1 rounded-sm bg-muted [image-rendering:pixelated]"
      />
    </div>
  )
}

export const batchingSlide: SlideDef = {
  id: 'batching',
  chapter: 'Web Workers',
  title: 'Thousands of tiny messages cancel out the worker',
  question: 'What happens to total time when one message carries many rows?',
  problem: 'An address import checks the email, postcode and IBAN of each row in a worker, with one message per row. Checking a row takes a few microseconds. Packing, queueing and unpacking its messages takes longer, and much of that lands on the main thread.',
  fix: 'Send rows in batches and return one compact typed array per batch. The validation is the same, with a tiny fraction of the messages.',
  caveat: 'One giant batch is not ideal either: you get no progress, cannot cancel, and pay for one big copy. Aim for batches that take the worker roughly 5 to 50 ms.',
  agent: {
    title: 'Batch small messages',
    prompt: 'If a worker gets thousands of small messages, send batches instead. Choose a size that keeps the worker busy for about 5 to 50 ms, so that progress and cancelling still work. Return one typed array per batch and transfer its buffer. Compare the number of messages and the main thread time before and after. When an item takes only microseconds, the messages cost more than the work.',
  },
  variants: {
    before: {
      label: 'one message per row',
      file: 'validate.ts',
      code: `
rows.forEach((row, index) => {
  worker.postMessage({ index, row })
})

worker.onmessage = (event) => {
  mark(event.data.index, event.data.errors)
}`,
    },
    after: {
      label: `batches of ${formatNumber(BATCH)} rows`,
      file: 'validate.ts and validate.worker.ts',
      code: `
// validate.ts
for (let from = 0; from < rows.length; from += 2000) {
  const batch = rows.slice(from, from + 2000)
  worker.postMessage({ from, batch })
}

// validate.worker.ts
self.onmessage = ({ data: { from, batch } }) => {
  // One byte per row, moved back without a copy.
  const errors = Uint8Array.from(batch, validateAddress)
  self.postMessage({ from, errors }, [errors.buffer])
}`,
    },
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
  Stage,
}
