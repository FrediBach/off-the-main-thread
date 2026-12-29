import { meta } from './meta'
import { useRef, useState } from 'react'
import { nextPaint } from '@/lib/bench/frames'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'
import { useWorkerClient } from '@/lib/worker-client'
import type { PhotoApi } from './photo.worker'
import { PREVIEW_HEIGHT, PREVIEW_WIDTH, photoSize } from './sizes'

const COLUMNS = 6
const ROWS = 2
const PHOTOS = COLUMNS * ROWS
/** Photos the worker decodes at the same time. Each needs its full size in memory for a moment. */
const AT_ONCE = 3

async function loadImage(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    await new Promise((resolve, reject) => {
      image.onload = resolve
      image.onerror = () => reject(new Error('A photo could not be loaded.'))
      image.src = url
    })
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}

function Stage({ params }: StageProps) {
  const worker = useWorkerClient<PhotoApi>(() => new Worker(new URL('./photo.worker.ts', import.meta.url), { type: 'module' }))
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const photos = useRef<{ megapixels: number; files: Blob[] }>({ megapixels: 0, files: [] })
  const [status, setStatus] = useState('')

  useScenario(async (ctx) => {
    const { megapixels } = ctx.params
    const { width, height } = photoSize(megapixels)
    const context = canvasRef.current!.getContext('2d')!
    context.clearRect(0, 0, COLUMNS * PREVIEW_WIDTH, ROWS * PREVIEW_HEIGHT)
    if (photos.current.megapixels !== megapixels) {
      const files: Blob[] = []
      for (let i = 0; i < PHOTOS; i++) {
        setStatus(`Taking photo ${i + 1} of ${PHOTOS}, not timed`)
        files.push((await worker().call('shoot', { width, height, seed: i + 1 })).value)
        ctx.signal.throwIfAborted()
      }
      photos.current = { megapixels, files }
    }
    const { files } = photos.current
    setStatus(`${PHOTOS} photos, ${formatNumber(files.reduce((sum, file) => sum + file.size, 0) / 1e6)} MB of JPEG`)
    const draw = (picture: CanvasImageSource, i: number) =>
      context.drawImage(picture, (i % COLUMNS) * PREVIEW_WIDTH, Math.floor(i / COLUMNS) * PREVIEW_HEIGHT, PREVIEW_WIDTH, PREVIEW_HEIGHT)
    await ctx.begin()

    if (ctx.variant === 'before') {
      await Promise.all(files.map(async (file, i) => {
        const image = await loadImage(file)
        const start = performance.now()
        draw(image, i)
        ctx.span('Main', start, performance.now(), `drawing photo ${i + 1}`)
      }))
    } else {
      let next = 0
      await Promise.all(Array.from({ length: AT_ONCE }, async () => {
        while (next < files.length) {
          ctx.signal.throwIfAborted()
          const i = next++
          const { value: bitmap, start, end } = await worker().call('preview', files[i])
          ctx.span('Worker', start, end, 'decoding')
          draw(bitmap, i)
          bitmap.close()
        }
      }))
    }
    await nextPaint()
    await ctx.end()
    const pixels = ctx.variant === 'before' ? width * height : PREVIEW_WIDTH * PREVIEW_HEIGHT
    return { decoded: (pixels * 4 * PHOTOS) / 1e6 }
  })

  return (
    <div className="flex h-full flex-col px-4 py-3 text-sm">
      <div className="flex justify-between">
        <span>Previews of {PHOTOS} photos with {params.megapixels} megapixels</span>
        <span className="text-muted-foreground">{status}</span>
      </div>
      <canvas
        ref={canvasRef}
        width={COLUMNS * PREVIEW_WIDTH}
        height={ROWS * PREVIEW_HEIGHT}
        role="img"
        aria-label="Photo previews"
        className="mt-3 min-h-0 w-full flex-1 rounded-sm bg-muted object-contain"
      />
    </div>
  )
}

export const decodeSlide: SlideDef = {
  ...meta,
  question: 'Can the page respond while the previews appear?',
  problem: 'An upload form draws each preview on a canvas. The browser loads the JPEG in the background, but the file stays compressed. When drawImage() needs the pixels, the main thread decodes the full photo even for a tiny preview.',
  fix: 'Send the file to a worker. The worker decodes the photo with ImageDecoder and draws a small preview on its own canvas. It transfers the bitmap to the page without a copy. The page can then draw it quickly.',
  caveat: 'If you only display photos, use an img element with decoding="async" and files of the right size. Use loading="lazy" only for images off screen. If Safari lacks ImageDecoder, use createImageBitmap(). In Firefox, that call runs on the main thread even from a worker, so it slowed this demo down. Decode a few photos at a time. Each briefly needs enough memory for the full image. This demo estimates image bytes from the dimensions.',
  variants: {
    before: {
      label: 'draw the loaded image',
      file: 'previews.ts',
      code: `
for (const file of files) {
  const image = new Image()
  image.onload = () => {
    // Decodes all the pixels first.
    context.drawImage(image, x, y, 240, 180)
  }
  image.src = URL.createObjectURL(file)
}`,
    },
    after: {
      label: 'decode and shrink in a worker',
      file: 'previews.worker.ts and previews.ts',
      code: `
// previews.worker.ts
self.onmessage = async ({ data: { id, file } }) => {
  // Without ImageDecoder, use createImageBitmap(file, { resizeWidth, … }).
  const decoder = new ImageDecoder({ data: file.stream(), type: file.type })
  const { image } = await decoder.decode()

  const small = new OffscreenCanvas(240, 180)
  small.getContext('2d').drawImage(image, 0, 0, 240, 180)
  image.close()
  decoder.close()

  const bitmap = small.transferToImageBitmap()
  self.postMessage({ id, bitmap }, [bitmap])
}

// previews.ts
worker.onmessage = ({ data: { id, bitmap } }) => {
  context.drawImage(bitmap, ...positionOf(id))
  bitmap.close()
}`,
    },
  },
  Stage,
}
