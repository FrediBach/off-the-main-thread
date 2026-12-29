import { feedBatches } from './queue'
import { meta } from './meta'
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

export function ValidationStage({ params, compareQueue = false }: StageProps & { compareQueue?: boolean }) {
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
    let pending = 0
    let peak = 0
    if (!compareQueue && ctx.variant === 'before') {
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
      const limit = ctx.variant === 'before' ? Math.ceil(rows.length / BATCH) : 2
      calls.push(feedBatches(rows.length, BATCH, limit, ctx.signal, async (from, end) => {
        messages += 2
        peak = Math.max(peak, ++pending)
        const sent = performance.now()
        const call = worker().call('validateMany', rows.slice(from, end))
        onMain(sent, 'posting a batch')
        const reply = await call
        pending--
        reply.value.forEach((errors, i) => mark(from + i, errors))
        ctx.span('Worker', reply.start, reply.end, 'validating')
        onMain(reply.receivedAt, 'handling replies')
      }))
    }
    const sending = performance.now() - start
    if (!compareQueue && ctx.variant === 'before') onMain(start, 'sending')
    try {
      await Promise.all(calls)
      await ctx.end()
    } finally {
      painting = false
    }
    context.putImageData(image, 0, 0)
    setSummary(`${formatNumber(invalid)} rows need attention`)
    return { messages, mainBusy, sending, peak }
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
  ...meta,
  question: 'How does the total time change if you send several rows per message?',
  problem: 'An app sends each address to a worker in a separate message. The worker checks the email address, postal code and IBAN in a few microseconds. The app spends longer packing, queuing and unpacking messages. The main thread does much of that work.',
  fix: 'Send the rows in batches. Return one compact typed array per batch. The worker runs the same checks with far fewer messages.',
  caveat: 'If you send one large batch, the app must copy it all at once. You cannot track progress or cancel the work. Aim for batches that take the worker about 5 to 50 ms each.',
  library: {
    name: 'TanStack Pacer',
    url: 'https://tanstack.com/pacer/latest/docs/guides/batching',
    description: 'collects rows until a batch fills up or a timer expires. Send the whole batch to the worker in one message.',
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
let next = 0
function sendBatch() {
  if (next >= rows.length) return
  const from = next
  next += 2000
  worker.postMessage({ from, batch: rows.slice(from, next) })
}
worker.onmessage = ({ data: { from, errors } }) => {
  errors.forEach((error, i) => mark(from + i, error))
  sendBatch()
}
sendBatch()
sendBatch()

// validate.worker.ts
self.onmessage = ({ data: { from, batch } }) => {
  // One byte per row, moved back without a copy.
  const errors = Uint8Array.from(batch, validateAddress)
  self.postMessage({ from, errors }, [errors.buffer])
}`,
    },
  },
  Stage: ValidationStage,
}
