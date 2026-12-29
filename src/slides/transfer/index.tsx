import { useRef, useState } from 'react'
import { median, nextFrame } from '@/lib/bench/frames'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps } from '@/lib/bench/types'
import { formatMetric, formatNumber } from '@/lib/format'
import { useWorkerClient } from '@/lib/worker-client'
import type { TransferApi } from './transfer.worker'

const ROUNDS = 6
const BYTES_PER_MEGAPIXEL = 4e6

interface Round {
  send: number
  receive: number
}

function Stage({ variant, params }: StageProps) {
  const worker = useWorkerClient<TransferApi>(() => new Worker(new URL('./transfer.worker.ts', import.meta.url), { type: 'module' }))
  const photo = useRef<Uint8ClampedArray<ArrayBuffer> | null>(null)
  const [rounds, setRounds] = useState<Round[]>([])
  const [away, setAway] = useState(false)
  const megabytes = params.megapixels * 4

  useScenario(async (ctx) => {
    const size = ctx.params.megapixels * BYTES_PER_MEGAPIXEL
    const transfer = ctx.variant === 'after'
    if (photo.current?.length !== size) photo.current = new Uint8ClampedArray(size).fill(128)
    // Start the worker and touch both heaps once before timing.
    photo.current = (await worker().call('meter', { pixels: photo.current, transfer: true }, [photo.current.buffer])).value.pixels
    setRounds([])
    await ctx.begin()

    const done: Round[] = []
    const roundTrips: number[] = []
    for (let i = 0; i < ROUNDS; i++) {
      ctx.signal.throwIfAborted()
      const start = performance.now()
      const pixels: Uint8ClampedArray<ArrayBuffer> = photo.current
      const pending = worker().call('meter', { pixels, transfer }, transfer ? [pixels.buffer] : [])
      setAway(pixels.length === 0)
      const reply = await pending
      roundTrips.push(performance.now() - start)
      photo.current = reply.value.pixels
      ctx.span('Main', start, start + reply.sendMs, 'postMessage')
      ctx.span('Main', reply.receivedAt, reply.receivedAt + reply.receiveMs, 'reading event.data')
      ctx.span('Worker', reply.start, reply.end, 'measuring exposure')
      done.push({ send: reply.sendMs, receive: reply.receiveMs })
      setAway(false)
      setRounds([...done])
      await nextFrame()
    }
    return {
      copying: done.reduce((sum, r) => sum + r.send + r.receive, 0),
      copied: transfer ? 0 : (ROUNDS * 2 * size) / 1e6,
      roundTrip: median(roundTrips),
    }
  })

  const copies = variant === 'before'
  return (
    <div className="flex h-full flex-col justify-between gap-3 overflow-auto px-3 py-3 text-xs sm:px-4 sm:text-sm">
      <div className="grid grid-cols-3 items-stretch gap-1 sm:grid-cols-[1fr_auto_1fr] sm:gap-3">
        <ThreadBox name="Main thread" holds={copies || !away} megabytes={megabytes} />
        <div className="grid place-content-center text-center text-muted-foreground">
          <span>{copies ? 'copies the pixels' : 'moves ownership'}</span>
          <svg viewBox="0 0 120 10" className="mx-auto mt-1 w-full sm:w-28" aria-hidden>
            <path d="M0 5H112M106 1l7 4-7 4" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </div>
        <ThreadBox name="Worker" holds={copies || away} megabytes={megabytes} />
      </div>
      <table className="w-full min-w-max [&_td]:pl-2">
        <thead className="text-muted-foreground">
          <tr>
            <th className="pb-1 text-left font-normal">Round trip</th>
            {Array.from({ length: ROUNDS }, (_, i) => <th key={i} className="pb-1 text-right font-normal">{i + 1}</th>)}
          </tr>
        </thead>
        <tbody>
          {(['send', 'receive'] as const).map((key) => (
            <tr key={key} className="border-t">
              <td className="py-1.5">{key === 'send' ? 'Main thread sends' : 'Main thread receives'}</td>
              {Array.from({ length: ROUNDS }, (_, i) => (
                <td key={i} className="py-1.5 text-right">{rounds[i] ? formatMetric(rounds[i][key], 'ms') : '–'}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ThreadBox({ name, holds, megabytes }: { name: string; holds: boolean; megabytes: number }) {
  return (
    <div className="rounded-md border p-1 sm:p-3">
      <div className="font-medium">{name}</div>
      <div className={`mt-2 grid h-12 place-content-center rounded-sm ${holds ? 'bg-heat-low text-foreground' : 'border border-dashed text-muted-foreground'}`}>
        {holds ? `${formatNumber(megabytes)} MB of pixels` : 'nothing here'}
      </div>
    </div>
  )
}

export const transferSlide: SlideDef = {
  id: 'transferables',
  chapter: 'Web Workers',
  title: 'Sending a photo to a worker is the slow part',
  question: 'How much time does the main thread spend sending pixels?',
  problem: 'A photo editor moved its filters into a worker and still stutters. By default postMessage copies its data. One 24 megapixel photo is 96\u00a0MB of raw pixels, copied once on the way there and again on the way back, and the main thread does its share both times.',
  fix: 'List the buffer as transferable. The browser hands over ownership of the memory instead of copying it, which takes about as long for one gigabyte as for one kilobyte.',
  caveat: 'After a transfer, the sender’s buffer is empty: its length is 0. If you still need the pixels, have the worker transfer them back, as this demo does. ArrayBuffer, ImageBitmap and OffscreenCanvas can be transferred, plain objects cannot.',
  agent: {
    title: 'Transfer large buffers',
    prompt: 'Check every `postMessage` call that sends an `ArrayBuffer`, a typed array or an `ImageBitmap`, in both directions. Transfer large ArrayBuffers or ImageBitmaps directly. For a typed array, send the view in the message and transfer its backing `ArrayBuffer` with `worker.postMessage({ pixels }, [pixels.buffer])`. If other views still need the buffer, copy the required range into an owned buffer first. The sender’s buffer is empty afterwards: make sure nothing reads it, and have the worker transfer it back if the page still needs it. Take care with a typed array that views part of a larger buffer, because the whole buffer is transferred.',
  },
  variants: {
    before: {
      label: 'copy the buffer',
      file: 'editor.ts',
      code: `
const { data } = context.getImageData(0, 0, w, h)

// Copies every pixel, on this thread.
worker.postMessage({ pixels: data })

worker.onmessage = (event) => {
  // And copies them again here.
  show(event.data.pixels)
}`,
    },
    after: {
      label: 'transfer the buffer',
      file: 'editor.ts',
      code: `
const { data } = context.getImageData(0, 0, w, h)

// The second argument lists what to move.
worker.postMessage({ pixels: data }, [data.buffer])

console.log(data.length) // 0, the worker owns it now

// In the worker, do the same on the way back:
self.postMessage({ pixels }, [pixels.buffer])`,
    },
  },
  params: [{
    id: 'megapixels', label: 'Photo size', initial: 24,
    options: [12, 24, 48].map((value) => ({ value, label: `${value} megapixels` })),
  }],
  metrics: [
    { key: 'copying', label: 'Main thread messaging', unit: 'ms', better: 'lower' },
    { key: 'roundTrip', label: 'Median round trip', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'copied', label: 'Data copied', unit: 'MB', better: 'lower' },
  ],
  Stage,
}
