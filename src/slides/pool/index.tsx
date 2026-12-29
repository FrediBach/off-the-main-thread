import { meta, COLUMNS, ROWS, PHOTOS } from './meta'
import { useEffect, useRef, useState } from 'react'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps } from '@/lib/bench/types'
import { WorkerClient } from '@/lib/worker-client'
import { THUMB_HEIGHT, THUMB_WIDTH } from './thumbnail'
import type { ThumbnailApi } from './thumbnail.worker'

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
  ...meta,
  question: 'How much time can extra workers save on this device?',
  problem: 'Before a gallery uploads photos, a worker shrinks each one. The page stays responsive, but the worker handles one photo at a time while other CPU cores sit idle.',
  fix: 'Start several workers. As each worker finishes, give it the next photo. The photos are independent, so doubling the number of cores can nearly halve the time.',
  caveat: 'Each worker needs memory and time to start. Keep the workers alive so you can reuse them. Extra workers beyond the number of cores do not help. Many processors have both fast and slow cores, so the work rarely splits evenly.',
  library: {
    name: 'workerpool',
    url: 'https://github.com/josdejong/workerpool',
    description: 'queues thumbnail jobs and gives each one to the next free worker. You supply the resize function.',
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
  Stage,
}
