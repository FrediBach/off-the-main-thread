import { meta } from './meta'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { median, nextPaint } from '@/lib/bench/frames'
import { sleep } from '@/lib/bench/run'
import { useScenario } from '@/lib/bench/scenario-context'
import type { ScenarioContext, SlideDef, StageProps, VariantId } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'
import { type Reply, useWorkerClient } from '@/lib/worker-client'
import type { PhotoApi } from '../decode/photo.worker'
import { photoSize } from '../decode/sizes'

const PHOTOS = 7
const MEGAPIXELS = 24
const WIDTH = 960
const HEIGHT = 720
/** Mostly forwards, with one look back. */
const ROUTE = [1, 2, 3, 2, 3, 4, 5]

/** The photos worth having decoded once this one is on the canvas, most likely first. */
const wanted = (index: number, variant: VariantId) =>
  (variant === 'after' ? [index, index + 1, index - 1] : []).filter((i) => i >= 0 && i < PHOTOS)

function Stage({ variant, running }: StageProps) {
  const worker = useWorkerClient<PhotoApi>(() => new Worker(new URL('../decode/photo.worker.ts', import.meta.url), { type: 'module' }))
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const files = useRef<Blob[]>([])
  const shooting = useRef<Promise<void> | null>(null)
  const ready = useRef(new Map<number, Promise<Reply<ImageBitmap>>>())
  const target = useRef(0)
  const recording = useRef<ScenarioContext | null>(null)
  const counts = useRef({ decoded: 0, held: 0 })
  const [index, setIndex] = useState(0)
  const [status, setStatus] = useState('Taking photos, not timed')
  const [available, setAvailable] = useState(false)

  /** Makes the files once. Not timed. */
  const shoot = () =>
    (shooting.current ??= (async () => {
      const size = photoSize(MEGAPIXELS)
      for (let i = files.current.length; i < PHOTOS; i++) {
        setStatus(`Taking photo ${i + 1} of ${PHOTOS}, not timed`)
        files.current.push((await worker().call('shoot', { ...size, seed: i + 21 })).value)
      }
      setStatus('')
      setAvailable(true)
    })().catch((error) => {
      shooting.current = null
      throw error
    }))

  /** Decodes a photo, or returns the one that is ready or under way. */
  const load = (i: number) => {
    let photo = ready.current.get(i)
    if (!photo) {
      photo = worker().call('decode', { file: files.current[i], width: WIDTH, height: HEIGHT })
      photo.then(({ start, end }) => recording.current?.span('Worker', start, end, `decoding photo ${i + 1}`), () => {})
      ready.current.set(i, photo)
      counts.current.decoded++
      counts.current.held = Math.max(counts.current.held, ready.current.size)
    }
    return photo
  }

  /** Lets go of all photos except these, then decodes the ones that are missing. */
  const keep = (indices: number[]) => {
    for (const [i, photo] of ready.current) {
      if (indices.includes(i)) continue
      ready.current.delete(i)
      photo.then(({ value }) => value.close(), () => {})
    }
    indices.forEach(load)
  }

  const draw = async (i: number) => {
    target.current = i
    const { value } = await load(i)
    if (target.current !== i) return false
    canvasRef.current!.getContext('2d')!.drawImage(value, 0, 0)
    setIndex(i)
    return true
  }

  /** Resolves to the time until the photo was on screen. */
  const show = async (i: number, clickedAt: number, active = variant) => {
    if (!(await draw(i))) return 0
    keep(wanted(i, active))
    await nextPaint()
    const took = performance.now() - clickedAt
    setStatus(`Click to photo ${formatNumber(Math.round(took))} ms`)
    return took
  }

  /** Counts from the last photo asked for, which may not be on screen yet. */
  const step = (by: number, clickedAt: number) => {
    const next = target.current + by
    if (next >= 0 && next < PHOTOS) show(next, clickedAt).catch(() => {})
  }

  useEffect(() => {
    // Rejects only when the slide unmounts.
    shoot().then(() => draw(target.current)).then(() => keep(wanted(target.current, variant))).catch(() => {})
  }, [variant])

  useEffect(() => () => {
    for (const photo of ready.current.values()) photo.then(({ value }) => value.close(), () => {})
    ready.current.clear()
  }, [])

  useScenario(async (ctx) => {
    await shoot()
    ctx.signal.throwIfAborted()
    await draw(0)
    keep([0])
    setStatus('')
    await ctx.begin()
    counts.current = { decoded: 0, held: ready.current.size }
    recording.current = ctx
    try {
      keep(wanted(0, ctx.variant))
      const times: number[] = []
      for (const next of ROUTE) {
        await sleep(ctx.params.look, ctx.signal)
        times.push(await show(next, performance.now(), ctx.variant))
      }
      await ctx.end()
      await Promise.all(ready.current.values())
      return {
        next: median(times),
        slowest: Math.max(...times),
        decoded: counts.current.decoded,
        held: (counts.current.held * WIDTH * HEIGHT * 4) / 1e6,
      }
    } finally {
      recording.current = null
    }
  })

  return (
    <div className="flex h-full flex-col px-4 py-3 text-sm">
      <div className="flex items-center gap-2">
        <Button variant="outline" size="icon-sm" aria-label="Previous photo" disabled={running || !available || index === 0} onClick={(event) => step(-1, event.timeStamp)}>
          <ChevronLeft />
        </Button>
        <Button variant="outline" size="icon-sm" aria-label="Next photo" disabled={running || !available || index === PHOTOS - 1} onClick={(event) => step(1, event.timeStamp)}>
          <ChevronRight />
        </Button>
        <span className="ml-2">Photo {index + 1} of {PHOTOS}, {MEGAPIXELS} megapixels</span>
        <span className="ml-auto text-muted-foreground">{status}</span>
      </div>
      <canvas
        ref={canvasRef}
        width={WIDTH}
        height={HEIGHT}
        role="img"
        aria-label={`Photo ${index + 1}`}
        className="mt-3 min-h-0 w-full flex-1 rounded-sm bg-muted object-contain"
      />
    </div>
  )
}

export const viewerSlide: SlideDef = {
  ...meta,
  question: 'How much extra memory does it take to show the next photo sooner?',
  problem: 'Each time you click “Next”, a worker decodes the photo. The page stays responsive, but you wait for the picture. While you look at it, the worker sits idle.',
  fix: 'As soon as a photo appears, decode the next photo and then the previous one. When you click, the viewer only needs to draw the bitmap. Release photos outside this group so memory use stays steady as the album grows.',
  caveat: 'This helps only if you spend longer on a photo than the worker takes to decode it. Try 50 ms per photo to see what happens when you move faster. After the last click, the worker still decodes photos you never see. Network downloads also use data. If visitors ask to save data, preload fewer photos. The demo estimates memory use from image dimensions.',
  variants: {
    before: {
      label: 'decode after the click',
      file: 'viewer.ts',
      code: `
async function show(index) {
  // Nobody has worked on this photo yet.
  const bitmap = await decodeInWorker(files[index])
  context.drawImage(bitmap, 0, 0)
  bitmap.close()
}`,
    },
    after: {
      label: 'have the neighbours decoded',
      file: 'viewer.ts',
      code: `
const ready = new Map() // index → promise of a bitmap

function load(index) {
  if (files[index] && !ready.has(index)) {
    ready.set(index, decodeInWorker(files[index]))
  }
  return ready.get(index)
}

async function show(index) {
  latest = index
  const bitmap = await load(index)
  if (index !== latest) return // Already one further.
  context.drawImage(bitmap, 0, 0)

  for (const [i, photo] of ready) {
    if (Math.abs(i - index) <= 1) continue
    ready.delete(i)
    photo.then((bitmap) => bitmap.close())
  }
  load(index + 1)
  load(index - 1)
}`,
    },
  },
  Stage,
}
