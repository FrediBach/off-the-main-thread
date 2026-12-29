import { useEffect, useRef, useState } from 'react'
import { median, nextPaint } from '@/lib/bench/frames'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps } from '@/lib/bench/types'
import { formatMetric } from '@/lib/format'
import type { LandscapeApi } from '@/lib/landscape.worker'
import { loadKernels } from '@/lib/wasm'
import { useWorkerClient } from '@/lib/worker-client'
import { JsBlur, MAX_RADIUS, WasmBlur } from './blur'

const DRAG = [3, 6, 10, 14, 18, 22, 18, 12]

interface Editor {
  width: number
  height: number
  js: JsBlur
  wasm: WasmBlur
}

function Stage({ variant, params, running }: StageProps) {
  const painter = useWorkerClient<LandscapeApi>(() => new Worker(new URL('../../lib/landscape.worker.ts', import.meta.url), { type: 'module' }))
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const editor = useRef<Promise<Editor> | null>(null)
  const [radius, setRadius] = useState(0)
  const [took, setTook] = useState<number | null>(null)
  const height = params.width / 2

  useEffect(() => {
    let live = true
    const width = params.width
    const size = { width, height: width / 2 }
    const loading = (async () => {
      const [{ value: pixels }, kernels] = await Promise.all([painter().call('paint', { ...size, seed: 5 }), loadKernels()])
      if (live) canvasRef.current?.getContext('2d')!.putImageData(new ImageData(pixels, width, size.height), 0, 0)
      const wasm = new WasmBlur(kernels, pixels, width, size.height)
      // Browsers start WASM on a fast but simple compiler. One call makes them prepare the optimised code.
      wasm.run(1)
      return { ...size, js: new JsBlur(pixels, width, size.height), wasm }
    })()
    loading.catch(() => {}) // Surfaces when the scenario awaits it.
    editor.current = loading
    setRadius(0)
    setTook(null)
    return () => {
      live = false
    }
  }, [params.width, painter])

  const apply = async (next: number, active = variant) => {
    setRadius(next)
    const { width, height, js, wasm } = await editor.current!
    const start = performance.now()
    const pixels = (active === 'before' ? js : wasm).run(next)
    const end = performance.now()
    canvasRef.current?.getContext('2d')!.putImageData(new ImageData(pixels, width, height), 0, 0)
    setTook(end - start)
    return { start, end }
  }

  useScenario(async (ctx) => {
    await editor.current
    await apply(1, ctx.variant) // Compile before timing.
    await ctx.begin()
    const times: number[] = []
    for (const next of DRAG) {
      ctx.signal.throwIfAborted()
      const { start, end } = await apply(next, ctx.variant)
      times.push(end - start)
      ctx.span('Main', start, end, `blur, radius ${next}`)
      await nextPaint()
    }
    return { blur: median(times) }
  })

  return (
    <div className="flex h-full flex-col px-4 py-3 text-sm">
      <canvas ref={canvasRef} width={params.width} height={height} role="img" aria-label="Photo being blurred" className="min-h-0 w-full flex-1 rounded-sm bg-muted object-cover" />
      <label className="mt-3 flex items-center gap-3">
        Blur
        <input
          type="range"
          min={0}
          max={MAX_RADIUS}
          value={radius}
          disabled={running}
          onChange={(event) => void apply(Number(event.target.value)).catch(() => {})}
          className="flex-1 accent-foreground"
        />
        <span className="w-40 text-right text-muted-foreground">
          {radius} px{took !== null && `, took ${formatMetric(took, 'ms')}`}
        </span>
      </label>
    </div>
  )
}

export const blurSlide: SlideDef = {
  id: 'photo-filter',
  chapter: 'WebAssembly',
  title: 'The blur slider lags behind the pointer',
  question: 'Does the blur finish within one frame?',
  problem: 'An image editor blurs the photo while the user drags a slider. Each step multiplies and adds hundreds of millions of numbers. JavaScript works through the red, green, blue and alpha of each pixel one after the other.',
  fix: 'Move the inner loops to WebAssembly and use SIMD instructions, which process four numbers at a time. One pixel fits exactly into one SIMD register. The source here is AssemblyScript, a TypeScript dialect, but Rust or C++ work the same way.',
  caveat: 'Without SIMD, WebAssembly is often no faster than well-written JavaScript. It pays off for long loops over numbers in its own memory, not for strings, objects or many short calls. To keep the page smooth as well, run it in a worker.',
  agent: {
    title: 'Use SIMD for long numeric loops',
    prompt: 'Consider WebAssembly with SIMD for hot loops over large numeric arrays, such as image or audio processing. First give the JavaScript version typed arrays and a loop without allocations, and measure that. Without SIMD, do not expect WebAssembly to win. Keep the JavaScript version as a reference and test that both agree within a small tolerance. If one call takes longer than a frame, run it in a worker.',
  },
  variants: {
    before: {
      label: 'JavaScript loops',
      file: 'blur.ts',
      code: `
for (let x = 0; x < width; x++) {
  let r = 0, g = 0, b = 0, a = 0

  for (let k = 0, i = x * 4; k < taps; k++, i += 4) {
    r += row[i] * weights[k]
    g += row[i + 1] * weights[k]
    b += row[i + 2] * weights[k]
    a += row[i + 3] * weights[k]
  }
  store(x, r, g, b, a)
}`,
    },
    after: {
      label: 'WebAssembly with SIMD',
      file: 'assembly/index.ts (AssemblyScript)',
      code: `
for (let x = 0; x < width; x++) {
  let sum = f32x4.splat(0) // r, g, b and a together

  for (let k = 0; k < taps; k++) {
    const weight = v128.load32_splat(weights + (k << 2))
    const pixel = v128.load(row + ((x + k) << 4))
    sum = f32x4.add(sum, f32x4.mul(pixel, weight))
  }
  v128.store(out + (x << 4), sum)
}`,
    },
  },
  params: [{
    id: 'width', label: 'Photo size', initial: 1400,
    options: [{ value: 1000, label: '1000 × 500 px' }, { value: 1400, label: '1400 × 700 px' }, { value: 2000, label: '2000 × 1000 px' }],
  }],
  metrics: [
    { key: 'blur', label: 'Median time per step', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'total', label: 'Whole drag', unit: 'ms', better: 'lower' },
  ],
  Stage,
}
