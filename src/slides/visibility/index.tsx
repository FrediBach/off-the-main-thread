import { meta } from './meta'
import type { SlideDef } from '@/lib/bench/types'
import { useRef, useState } from 'react'
import { nextFrame, nextPaint } from '@/lib/bench/frames'
import { useScenario } from '@/lib/bench/scenario-context'
import { themeColor } from '@/lib/theme'
import { watchVisibility } from '@/lib/visibility'

const charts = ['Traffic', 'Orders', 'Searches', 'Signups', 'Payments', 'Messages']

function Stage() {
  const viewport = useRef<HTMLDivElement>(null)
  const [draws, setDraws] = useState(0)
  useScenario(async (ctx) => {
    const root = viewport.current!
    root.scrollTop = 0
    const canvases = [...root.querySelectorAll('canvas')]
    const visible = new Set<HTMLCanvasElement>()
    const stops = canvases.map((canvas) => watchVisibility(canvas, (active) => {
      if (active) visible.add(canvas)
      else visible.delete(canvas)
    }, root))
    const line = themeColor('signal')
    try {
      let count = 0
      let work = 0
      await ctx.begin()
      for (let frame = 0; frame < 72; frame++) {
        ctx.signal.throwIfAborted()
        if (frame === 24 || frame === 48) {
          root.scrollTop = frame === 24 ? root.clientHeight * 2 : 0
          await nextPaint()
        }
        const start = performance.now()
        canvases.forEach((canvas, index) => {
          if (ctx.variant === 'after' && !visible.has(canvas)) return
          const g = canvas.getContext('2d')!
          g.clearRect(0, 0, canvas.width, canvas.height)
          g.strokeStyle = line
          g.lineWidth = 2
          g.beginPath()
          for (let x = 0; x < canvas.width; x++) {
            const t = x + frame * 3 + index * 130
            g.lineTo(x, 72 + 38 * Math.sin(t / 40) + 16 * Math.cos(t / 12) + 8 * Math.cos(t / 3))
          }
          g.stroke()
          count++
        })
        work += performance.now() - start
        setDraws(count)
        await nextFrame()
      }
      return { draws: count, work }
    } finally {
      stops.forEach((stop) => stop())
    }
  })
  return (
    <div className="flex h-full flex-col gap-3 p-5 text-sm">
      <p>Six live charts · {draws} draws</p>
      <div ref={viewport} className="min-h-0 flex-1 overflow-hidden border">
        {charts.map((name) => (
          <div key={name} className="flex h-full flex-col p-3">
            <strong>{name}</strong>
            <canvas width={600} height={144} className="min-h-0 w-full flex-1" role="img" aria-label={name + ' trend'} />
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">One chart in view · Traffic → Searches → Traffic</p>
    </div>
  )
}

export const visibilitySlide: SlideDef = {
  ...meta,
  question: 'How many charts need an update each frame?',
  problem: 'The dashboard redraws six charts even when you can see only one. Scrolling a chart out of view leaves its drawing loop running.',
  fix: 'Track which charts you can see in the scroll area. Draw only those charts. When a chart comes back into view, draw its current state. When the tab is hidden, pause the drawing loops.',
  caveat: 'The browser reports visibility changes after they happen. Keep essential work separate from drawing. This demo counts drawing calls and measures how long it takes to issue them. It excludes later work on the GPU.',
  library: {
    name: 'react-intersection-observer',
    url: 'https://github.com/thebuilder/react-intersection-observer',
    description: 'lets React charts share an observer. Use the inView flag to pause drawing while a chart is off screen.',
  },
  variants: {
    before: {
      label: 'draw every chart', file: 'charts.ts',
      code: `
function frame(time) {
  charts.forEach(chart => chart.draw(time))
  requestAnimationFrame(frame)
}`,
    },
    after: {
      label: 'draw on demand', file: 'charts.ts',
      code: `
// Per chart. Disconnect when the chart unmounts.
let id
let visible = false
function draw(time) {
  chart.draw(time)
  id = requestAnimationFrame(draw)
}
function refresh() {
  cancelAnimationFrame(id)
  if (visible && !document.hidden)
    id = requestAnimationFrame(draw)
}
const observer = new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting
  refresh()
})
observer.observe(chart.canvas)
document.addEventListener('visibilitychange', refresh)
function dispose() {
  observer.disconnect()
  document.removeEventListener('visibilitychange', refresh)
  cancelAnimationFrame(id)
}`,
    },
  },
  Stage,
}
