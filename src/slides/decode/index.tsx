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
  id: 'image-decoding',
  chapter: 'Web Workers',
  title: 'The page hangs while photo previews appear',
  question: 'Can the page respond while the previews appear?',
  problem: 'An upload form draws a preview of each photo on a canvas. The files are loaded in the background, but a loaded JPEG is still compressed. The browser unpacks it when drawImage() needs the pixels, on the main thread and at full size, for a preview as big as a stamp.',
  fix: 'Give the file to a worker. It unpacks the photo with ImageDecoder and draws it small on a canvas of its own. The finished bitmap moves to the page without a copy, and drawing it there takes next to no time.',
  caveat: 'If you only want to show pictures, you need no canvas: use an img element with decoding="async" and files of the right size. Use loading="lazy" only for offscreen images. Safari may lack ImageDecoder, so fall back to createImageBitmap(). Do not use that everywhere: Firefox runs it on the main thread even from a worker, which made this demo slower. Decode a few photos at a time, as each needs its full size in memory for a moment. The amount of image data here is calculated from the dimensions, not measured.',
  agent: {
    title: 'Decode images off the main thread',
    prompt: 'If code draws photos to a canvas or reads their pixels, check whether they are decoded on the main thread. In a trace this shows up as “Image decode” next to `drawImage`. Pass the `File` or `Blob` to a worker, decode it with `ImageDecoder`, draw it at the target size on an `OffscreenCanvas` and transfer the bitmap back. Where `ImageDecoder` is missing, use `createImageBitmap` with `resizeWidth` and `resizeHeight`. Do not use that everywhere, because Firefox decodes for it on the main thread even in a worker. Keep the aspect ratio, test with a rotated phone photo, limit how many are decoded at once, and call `close()` on every frame, decoder and bitmap. If the page only displays images, remove the canvas and use `img` with `srcset` and `decoding="async"`. Use `loading="lazy"` only for offscreen images. Load the largest visible image eagerly.',
  },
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
  params: [{
    id: 'megapixels', label: 'Photo size', initial: 12,
    options: [3, 12, 24].map((value) => ({ value, label: `${value} megapixel photos` })),
  }],
  metrics: [
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'blocked', label: 'Excess frame time over 50 ms', unit: 'ms', better: 'lower' },
    { key: 'total', label: 'Time to all previews', unit: 'ms', better: 'lower' },
    { key: 'decoded', label: 'Image data to draw from', unit: 'MB', better: 'lower' },
  ],
  Stage,
}
