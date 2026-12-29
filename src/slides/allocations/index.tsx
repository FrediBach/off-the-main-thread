import { meta } from './meta'
import type { SlideDef } from '@/lib/bench/types'
import { useEffect, useRef, useState } from 'react'
import { nextFrame } from '@/lib/bench/frames'
import { useScenario } from '@/lib/bench/scenario-context'
import { paintLandscape } from '@/lib/landscape'

const WIDTH = 800
const HEIGHT = 400
const STEPS = 48

function Stage() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const source = useRef<Uint8ClampedArray<ArrayBuffer> | null>(null)
  const [bytes, setBytes] = useState(0)

  useEffect(() => {
    const input = (source.current = paintLandscape(WIDTH, HEIGHT, 5))
    canvas.current!.getContext('2d')!.putImageData(new ImageData(input, WIDTH), 0, 0)
  }, [])

  useScenario(async (ctx) => {
    const draw = canvas.current!.getContext('2d')!
    const input = source.current!
    let output: ImageData | undefined
    let allocated = 0
    await ctx.begin()
    for (let step = 0; step < STEPS; step++) {
      ctx.signal.throwIfAborted()
      const start = performance.now()
      if (ctx.variant === 'before' || !output) {
        output = draw.createImageData(WIDTH, HEIGHT)
        allocated += output.data.byteLength
      }
      const delta = Math.round(Math.sin(step / STEPS * 2 * Math.PI) * 65)
      const pixels = output.data
      for (let i = 0; i < input.length; i += 4) {
        pixels[i] = input[i] + delta
        pixels[i + 1] = input[i + 1]
        pixels[i + 2] = input[i + 2] - delta
        pixels[i + 3] = 255
      }
      draw.putImageData(output, 0, 0)
      ctx.span('Main', start, performance.now(), 'tint preview')
      setBytes(allocated)
      await nextFrame()
    }
    return { bytes: allocated / 1e6 }
  })
  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <p className="text-sm">Colour temperature · {(bytes / 1e6).toFixed(2)} MB allocated</p>
      <canvas ref={canvas} className="min-h-0 w-full flex-1 rounded-sm object-cover" width={WIDTH} height={HEIGHT} role="img" aria-label="Mountain landscape with a changing tint" />
    </div>
  )
}

export const allocationsSlide: SlideDef = {
  ...meta,
  question: 'Can you reuse the same image for every color?',
  problem: 'A photo editor requests 1.28 MB of memory for each of 48 color previews. It drops the reference to the previous image but still requests new memory each time.',
  fix: 'Create one output image per drag. For each preview, use the original image to overwrite every pixel in the output. Send the result to the canvas.',
  caveat: 'The graph shows the total number of bytes the editor requested for pixels. It cannot tell you when garbage collection ran or whether it caused a pause. Look at an allocation trace before you blame a pause on garbage collection.',
  variants: {
    before: {
      label: 'allocate each frame', file: 'preview.ts',
      code: `
function preview(tint) {
  const image = ctx.createImageData(w, h)
  applyTint(source, image.data, tint)
  ctx.putImageData(image, 0, 0)
}`,
    },
    after: {
      label: 'reuse the output', file: 'preview.ts',
      code: `
const image = ctx.createImageData(w, h)
function preview(tint) {
  applyTint(source, image.data, tint)
  ctx.putImageData(image, 0, 0)
}`,
    },
  },
  Stage,
}
