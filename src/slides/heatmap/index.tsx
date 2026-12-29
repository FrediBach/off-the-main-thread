import { meta } from './meta'
import { useEffect, useRef, useState } from 'react'
import { median, nextPaint } from '@/lib/bench/frames'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps } from '@/lib/bench/types'
import { getGpuDevice } from '@/lib/gpu'
import { useIsDark } from '@/lib/theme'
import { type HeatmapRenderer, createCpuHeatmap, createGpuHeatmap } from './renderers'
import { CLOSING, GRID_HEIGHT, GRID_WIDTH, OPENING, SHOPS, createVisits } from './visits'

const clock = (hour: number) => `${Math.floor(hour)}:${String(Math.round((hour % 1) * 60)).padStart(2, '0')}`

function Stage({ variant, params, running }: StageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const renderer = useRef<Promise<HeatmapRenderer> | null>(null)
  const [hour, setHour] = useState(12)
  const hourRef = useRef(hour)
  const dark = useIsDark()

  useEffect(() => {
    const canvas = canvasRef.current!
    const loading = (async () => {
      const visits = createVisits(params.visits)
      if (variant === 'before') return createCpuHeatmap(canvas, visits)
      const device = await getGpuDevice()
      if (!device) throw new Error('WebGPU is not available.')
      return createGpuHeatmap(canvas, visits, device)
    })()
    renderer.current = loading
    let live = true
    loading.then((r) => (live ? r.render(hourRef.current) : undefined)).catch(() => {}) // Surfaces in the scenario.
    return () => {
      live = false
      loading.then((r) => r.destroy()).catch(() => {})
    }
  }, [variant, params.visits, dark])

  const show = async (next: number) => {
    const active = await renderer.current!
    hourRef.current = next
    setHour(next)
    const start = performance.now()
    const { submitted } = await active.render(next)
    return { start, submitted, end: performance.now() }
  }

  useScenario(async (ctx) => {
    await show(OPENING) // Compile before timing.
    await ctx.begin()
    const times: number[] = []
    let main = 0
    for (let next = OPENING; next <= CLOSING; next++) {
      ctx.signal.throwIfAborted()
      const { start, submitted, end } = await show(next)
      ctx.span('Main', start, submitted, ctx.variant === 'before' ? 'computing density' : 'recording commands')
      if (ctx.variant === 'after') ctx.span('GPU', submitted, end, 'computing density')
      times.push(end - start)
      main += submitted - start
      await nextPaint()
    }
    return { update: median(times), main }
  })

  return (
    <div className="flex h-full flex-col px-4 py-3 text-sm">
      <div className="relative m-auto w-full max-w-[488px] shrink-0" style={{ aspectRatio: `${GRID_WIDTH} / ${GRID_HEIGHT}` }}>
        <canvas key={`${variant}-${params.visits}-${dark}`} ref={canvasRef} width={GRID_WIDTH} height={GRID_HEIGHT} role="img" aria-label={`Visitor density at ${clock(hour)}`} className="size-full rounded-sm" />
        <svg viewBox={`0 0 ${GRID_WIDTH} ${GRID_HEIGHT}`} className="pointer-events-none absolute inset-0 size-full" aria-hidden>
          {SHOPS.map((shop) => (
            <g key={shop.name}>
              <rect x={shop.x} y={shop.y} width={shop.width} height={shop.height} rx={2} fill="none" stroke="var(--input)" />
              <text x={shop.x + 6} y={shop.y + 14} fontSize={11} fill="var(--foreground)" stroke="var(--card)" strokeWidth={3} paintOrder="stroke">{shop.name}</text>
            </g>
          ))}
        </svg>
      </div>
      <label className="mt-3 flex items-center gap-3">
        Time of day
        <input
          type="range"
          min={OPENING}
          max={CLOSING}
          step={0.25}
          value={hour}
          disabled={running}
          onChange={(event) => void show(Number(event.target.value)).catch(() => {})}
          className="min-w-0 flex-1 accent-foreground"
        />
        <span className="w-12 text-right">{clock(hour)}</span>
      </label>
    </div>
  )
}

export const heatmapSlide: SlideDef = {
  ...meta,
  question: 'Which version can keep up with the time slider?',
  problem: 'A shopping center maps where visitors spent time each hour. Each time you move the slider, the app gives each visit a weight based on the time. It spreads that weight across nearby cells. With hundreds of thousands of visits, the map falls behind.',
  fix: 'Keep the visits in GPU memory. Run a compute shader once per visit to process thousands of visits in parallel. A second pass finds the highest value. A third adds color to the pixels. JavaScript sends only the new hour and gets no data back.',
  caveat: 'Several visits can update the same cell at once, so use atomic integers for the grid. For a few thousand visits, the CPU version is simpler and fast enough. Keep it for devices without WebGPU.',
  library: {
    name: 'deck.gl’s HeatmapLayer',
    url: 'https://deck.gl/docs/api-reference/aggregation-layers/heatmap-layer',
    description: 'turns weighted points into a density map on the GPU. You choose how much each visit counts for the selected hour.',
  },
  variants: {
    before: {
      label: 'JavaScript on the CPU',
      file: 'heatmap.ts',
      code: `
for (const visit of visits) {
  const weight = closeness(visit.hour, hour)

  // Spread this visit over the cells around it.
  for (const cell of cellsWithin(visit, radius)) {
    grid[cell.index] += weight * falloff(cell.distance)
  }
}
paint(grid)`,
    },
    after: {
      label: 'WebGPU compute shader',
      file: 'heatmap.wgsl',
      code: `
@compute @workgroup_size(128)
fn splat(@builtin(global_invocation_id) id: vec3u) {
  let visit = visits[id.x]; // one run per visit
  let weight = closeness(visit.hour, hour);

  for (var y = lo.y; y <= hi.y; y++) {
    for (var x = lo.x; x <= hi.x; x++) {
      let value = u32(weight * falloff(x, y) * 256.0);
      atomicAdd(&grid[y * width + x], value);
    }
  }
}`,
    },
  },
  Stage,
}
