import { useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { median, nextFrame } from '@/lib/bench/frames'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'
import { getGpuDevice } from '@/lib/gpu'
import { useIsDark } from '@/lib/theme'
import { type View, createPoints } from './points'
import { type ScatterRenderer, createCanvasScatter, createGpuScatter } from './renderers'

const DURATION = 3000
const HOME: View = { x: 0, y: 0, zoom: 1 }

const clampView = ({ x, y, zoom }: View): View => {
  const z = Math.min(40, Math.max(1, zoom))
  const limit = 1 - 1 / z
  return { x: Math.min(limit, Math.max(0, x)), y: Math.min(limit, Math.max(0, y)), zoom: z }
}

/** A smooth zoom towards the busy hours and back. */
const scriptedView = (t: number): View => {
  const zoom = 1 + 4 * Math.sin(Math.PI * t) ** 2
  const span = 1 - 1 / zoom
  return { x: span * (0.35 + 0.4 * t), y: span * 0.35, zoom }
}

function Stage({ variant, params, running }: StageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const renderer = useRef<Promise<ScatterRenderer> | null>(null)
  const view = useRef<View>(HOME)
  const scheduled = useRef(0)
  const dark = useIsDark()

  const moveTo = (next: View) => {
    view.current = clampView(next)
    if (scheduled.current) return
    scheduled.current = requestAnimationFrame(async () => {
      scheduled.current = 0
      const active = await renderer.current?.catch(() => null)
      active?.render(view.current)
    })
  }

  useEffect(() => {
    const canvas = canvasRef.current!
    const loading = (async () => {
      const points = createPoints(params.points)
      if (variant === 'before') return createCanvasScatter(canvas, points)
      const device = await getGpuDevice()
      if (!device) throw new Error('WebGPU is not available.')
      return createGpuScatter(canvas, points, device)
    })()
    renderer.current = loading
    moveTo(view.current)

    const at = (event: MouseEvent) => {
      const box = canvas.getBoundingClientRect()
      return { x: (event.clientX - box.left) / box.width, y: 1 - (event.clientY - box.top) / box.height }
    }
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const { x, y } = at(event)
      const { x: ox, y: oy, zoom } = view.current
      const next = Math.min(40, Math.max(1, zoom * Math.exp(-event.deltaY * 0.004)))
      // Keep the point under the pointer in place.
      moveTo({ x: ox + x / zoom - x / next, y: oy + y / zoom - y / next, zoom: next })
    }
    const onMove = (event: PointerEvent) => {
      if (!(event.buttons & 1)) return
      const box = canvas.getBoundingClientRect()
      const { x, y, zoom } = view.current
      moveTo({ x: x - event.movementX / box.width / zoom, y: y + event.movementY / box.height / zoom, zoom })
    }
    const onDown = (event: PointerEvent) => canvas.setPointerCapture(event.pointerId)
    const observer = new ResizeObserver(() => moveTo(view.current))
    observer.observe(canvas)
    canvas.addEventListener('wheel', onWheel, { passive: false })
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    return () => {
      cancelAnimationFrame(scheduled.current)
      scheduled.current = 0
      observer.disconnect()
      canvas.removeEventListener('wheel', onWheel)
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      renderer.current = null
      loading.then((r) => r.destroy()).catch(() => {})
    }
  }, [variant, params.points, dark])

  useScenario(async (ctx) => {
    const active = await renderer.current!
    active.render(HOME) // Compile before timing.
    await ctx.begin()
    const start = performance.now()
    const gaps: number[] = []
    let main = 0
    let last = start
    while (last - start < DURATION) {
      ctx.signal.throwIfAborted()
      const drawStart = performance.now()
      active.render(scriptedView((last - start) / DURATION))
      const drawEnd = performance.now()
      main += drawEnd - drawStart
      ctx.span('Main', drawStart, drawEnd, 'drawing')
      await nextFrame()
      const now = performance.now()
      gaps.push(now - last)
      last = now
    }
    await ctx.end()
    moveTo(HOME)
    return { fps: (gaps.length / (last - start)) * 1000, frame: median(gaps), main: main / gaps.length }
  })

  return (
    <div className="relative flex h-full flex-col px-4 py-3 text-sm">
      <div className="flex items-center justify-between">
        <span>{formatNumber(params.points)} requests, response time over one day</span>
        <span className="flex items-center gap-3 text-muted-foreground">
          Drag to pan, scroll to zoom
          <Button variant="outline" size="sm" disabled={running} onClick={() => moveTo(HOME)}>Reset view</Button>
        </span>
      </div>
      <canvas
        key={`${variant}-${params.points}-${dark}`}
        ref={canvasRef}
        role="img"
        aria-label="Scatter plot of response times"
        className="mt-2 min-h-0 w-full flex-1 cursor-grab touch-none border-b border-l active:cursor-grabbing"
      />
    </div>
  )
}

export const scatterSlide: SlideDef = {
  id: 'scatter-plot',
  chapter: 'WebGPU',
  title: 'Zooming a large scatter plot turns into a slideshow',
  question: 'How many frames can this device draw while you zoom?',
  problem: 'An operations team explores a day of requests, one dot per request, to spot outliers that averages hide. Canvas 2D draws one dot per call. At a million dots, that is a million calls for every frame, and panning turns into a series of stills.',
  fix: 'Upload the points once and draw them all with a single instanced WebGPU call. Panning and zooming change three numbers. The graphics card works out where each dot goes.',
  caveat: 'You give up conveniences: text, axes and hit testing are yours to build, usually as HTML or SVG on top. Test Canvas 2D first. The crossover depends on your marks and devices.',
  agent: {
    title: 'Draw many marks in one call',
    prompt: 'Use 10,000 marks per frame as a starting point for testing Canvas 2D. If drawing misses the frame budget, upload the data to a GPU buffer once and draw it with a single instanced WebGPU call. To pan and zoom, update only a small uniform buffer. Build text and axes as HTML or SVG on top, and plan how hit testing will work. Handle a lost device, and keep a fallback for browsers without WebGPU.',
  },
  variants: {
    before: {
      label: 'Canvas 2D',
      file: 'plot.ts',
      code: `
function render(view: View) {
  context.clearRect(0, 0, width, height)

  for (const point of points) {
    const { x, y } = project(point, view)
    context.fillRect(x, y, 2, 2)
  }
}`,
    },
    after: {
      label: 'WebGPU instancing',
      file: 'plot.ts',
      code: `
// Once:
device.queue.writeBuffer(vertices, 0, points)

// Every frame:
function render(view: View) {
  device.queue.writeBuffer(uniforms, 0, toFloats(view))

  const pass = encoder.beginRenderPass(target)
  pass.setPipeline(pipeline)
  pass.setVertexBuffer(0, vertices)
  pass.draw(4, points.length) // 4 corners, n dots
  pass.end()
  device.queue.submit([encoder.finish()])
}`,
    },
  },
  params: [{
    id: 'points', label: 'Number of points', initial: 1000000,
    options: [100000, 500000, 1000000].map((value) => ({ value, label: `${formatNumber(value)} points` })),
  }],
  metrics: [
    { key: 'fps', label: 'Frame rate', unit: 'fps', better: 'higher' },
    { key: 'frame', label: 'Median frame', unit: 'ms', better: 'lower' },
    { key: 'main', label: 'Main thread per frame', unit: 'ms', better: 'lower' },
  ],
  requires: 'webgpu',
  Stage,
}
