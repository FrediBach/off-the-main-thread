import { useEffect, useRef, useState } from 'react'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps } from '@/lib/bench/types'
import { WorkerClient } from '@/lib/worker-client'
import { poolSize } from './size'
import { THUMB_HEIGHT, THUMB_WIDTH } from './thumbnail'
import type { ThumbnailApi } from './thumbnail.worker'

const COLUMNS = 12
const ROWS = 4
const PHOTOS = COLUMNS * ROWS

// Leave one core for the main thread.
const spareCores = poolSize(PHOTOS, navigator.hardwareConcurrency)
const sizes = [...new Set([2, 4, spareCores].filter((n) => n <= spareCores))].sort((a, b) => a - b)

const createClient = () =>
  new WorkerClient<ThumbnailApi>(new Worker(new URL('./thumbnail.worker.ts', import.meta.url), { type: 'module' }))

function Stage({ variant, params }: StageProps) {
  const size = variant === 'before' ? 1 : params.workers
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pool = useRef<WorkerClient<ThumbnailApi>[]>([])
  const [done, setDone] = useState(0)

  useEffect(() => {
    pool.current = Array.from({ length: size }, createClient)
    return () => pool.current.forEach((client) => client.terminate())
  }, [size])

  useScenario(async (ctx) => {
    const context = canvasRef.current!.getContext('2d')!
    context.clearRect(0, 0, COLUMNS * THUMB_WIDTH, ROWS * THUMB_HEIGHT)
    setDone(0)
    // Start-up and a first job are not timed, so every worker is loaded and compiled.
    await Promise.all(pool.current.map((client) => client.call('thumbnail', 0)))
    await ctx.begin()

    let next = 0
    let finished = 0
    await Promise.all(
      pool.current.map(async (client, i) => {
        const lane = pool.current.length === 1 ? 'Worker' : `Worker ${i + 1}`
        while (next < PHOTOS) {
          ctx.signal.throwIfAborted()
          const photo = next++
          const reply = await client.call('thumbnail', photo + 1)
          ctx.span(lane, reply.start, reply.end, `photo ${photo + 1}`)
          const image = new ImageData(reply.value, THUMB_WIDTH, THUMB_HEIGHT)
          context.putImageData(image, (photo % COLUMNS) * THUMB_WIDTH, Math.floor(photo / COLUMNS) * THUMB_HEIGHT)
          setDone(++finished)
        }
      }),
    )
    await ctx.end()
  })

  return (
    <div className="flex h-full flex-col px-4 py-3 text-sm">
      <div className="flex justify-between">
        <span>{size === 1 ? '1 worker' : `${size} workers`}</span>
        <span className="text-muted-foreground">{done} of {PHOTOS} photos</span>
      </div>
      <canvas
        ref={canvasRef}
        width={COLUMNS * THUMB_WIDTH}
        height={ROWS * THUMB_HEIGHT}
        role="img"
        aria-label="Generated thumbnails"
        className="mt-3 min-h-0 w-full flex-1 rounded-sm bg-muted object-contain"
      />
    </div>
  )
}

export const poolSlide: SlideDef = {
  id: 'worker-pool',
  chapter: 'Web Workers',
  title: 'One worker thumbnails 48 photos one by one',
  question: 'How much time can extra workers save on this device?',
  problem: 'A gallery upload shrinks photos in a worker before sending them. The page stays responsive, but the worker takes the photos in turn and the rest of the processor sits idle.',
  fix: 'Start several workers and let each one take the next photo as soon as it is free. The photos do not depend on each other, so the time drops almost in step with the number of cores.',
  caveat: 'Each worker needs its own memory and start-up time, so keep the pool alive and reuse it. More workers than cores gains nothing. Many processors mix fast and slow cores, so expect less than a perfect split.',
  agent: {
    title: 'Spread independent items over a pool',
    prompt: 'When a worker handles many independent items one by one, use a pool. Reuse a pool sized to `Math.min(jobs.length, Math.max(1, (navigator.hardwareConcurrency || 4) - 1))`. Let each worker take the next item from a shared queue as soon as it is free, rather than splitting the list up front. Keep results in their original order, make sure one failed item does not stop the rest, and watch memory use when items are large.',
  },
  variants: {
    before: {
      label: 'one worker',
      file: 'thumbnails.ts',
      code: `
const worker = createWorker()

for (const photo of photos) {
  show(await worker.thumbnail(photo))
}`,
    },
    after: {
      label: 'worker pool',
      file: 'thumbnails.ts',
      code: `
const cores = navigator.hardwareConcurrency || 4
const size = Math.min(photos.length, Math.max(1, cores - 1))
const pool = Array.from({ length: size }, createWorker)

// Each worker pulls its next photo from one shared queue.
let next = 0
await Promise.all(
  pool.map(async (worker) => {
    while (next < photos.length) {
      const i = next++
      try {
        showAt(i, await worker.thumbnail(photos[i]))
      } catch (error) {
        showErrorAt(i, error)
      }
    }
  }),
)`,
    },
  },
  params: [{
    id: 'workers', label: 'Pool size', initial: spareCores,
    options: sizes.map((value) => ({ value, label: value === spareCores ? `Pool of ${value} (default)` : `Pool of ${value}` })),
  }],
  metrics: [
    { key: 'total', label: 'Time to finish', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
  ],
  Stage,
}
