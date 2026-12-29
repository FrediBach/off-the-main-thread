import { useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { useScenario } from '@/lib/bench/scenario-context'
import { sleep } from '@/lib/bench/run'
import type { SlideDef, StageProps } from '@/lib/bench/types'
import { usePlayback } from '@/lib/use-playback'
import { block } from '@/lib/busy'
import { themeColor, useIsDark } from '@/lib/theme'
import { WorkerClient } from '@/lib/worker-client'
import type { ChartApi } from './chart.worker'
import { type ChartColours, LiveChart } from './live-chart'

const DURATION = 3500
const PAUSE = 320

interface Controls {
  resize(width: number, height: number, ratio: number): void
  setColours(colours: ChartColours): void
  startRecording(): Promise<void>
  stopRecording(): Promise<number[]>
  destroy(): void
}

const colours = (): ChartColours => ({
  line: themeColor('ring'),
  grid: themeColor('grid'),
  text: themeColor('muted-foreground'),
})

function chartOnMain(canvas: HTMLCanvasElement, ratio: number): Controls {
  const chart = new LiveChart(canvas, ratio, colours())
  return {
    resize: (...size) => chart.resize(...size),
    setColours: (next) => chart.setColours(next),
    startRecording: async () => chart.startRecording(),
    stopRecording: async () => chart.stopRecording(),
    destroy: () => chart.destroy(),
  }
}

function chartInWorker(canvas: HTMLCanvasElement, ratio: number): Controls {
  const client = new WorkerClient<ChartApi>(new Worker(new URL('./chart.worker.ts', import.meta.url), { type: 'module' }))
  const offscreen = canvas.transferControlToOffscreen()
  const ignore = () => {} // Calls only reject once the worker is terminated.
  client.call('start', { canvas: offscreen, ratio, colours: colours() }, [offscreen]).catch(ignore)
  return {
    resize: (width, height, r) => void client.call('resize', { width, height, ratio: r }).catch(ignore),
    setColours: (next) => void client.call('setColours', next).catch(ignore),
    startRecording: async () => void (await client.call('startRecording', null)),
    stopRecording: async () => (await client.call('stopRecording', null)).value,
    destroy: () => client.terminate(),
  }
}

function Stage({ variant, running }: StageProps) {
  const { playing, toggle } = usePlayback(running)
  const hostRef = useRef<HTMLDivElement>(null)
  const chart = useRef<Controls | null>(null)
  const dark = useIsDark()

  useEffect(() => {
    if (!playing) return
    // A canvas can be handed to a worker only once, so each mount gets a new one.
    const host = hostRef.current!
    const canvas = document.createElement('canvas')
    canvas.className = 'absolute inset-0 size-full'
    host.append(canvas)
    const ratio = Math.min(devicePixelRatio, 2)
    const size = () => [Math.round(host.clientWidth * ratio), Math.round(host.clientHeight * ratio)] as const
    ;[canvas.width, canvas.height] = size()
    const controls = (variant === 'before' ? chartOnMain : chartInWorker)(canvas, ratio)
    chart.current = controls
    const observer = new ResizeObserver(() => controls.resize(...size(), ratio))
    observer.observe(host)
    return () => {
      observer.disconnect()
      controls.destroy()
      chart.current = null
      canvas.remove()
    }
  }, [variant, playing])

  useEffect(() => chart.current?.setColours(colours()), [dark])

  useScenario(async (ctx) => {
    await chart.current!.startRecording() // Resolves once the worker is up.
    await ctx.begin()
    await chart.current!.startRecording()
    const start = performance.now()
    while (performance.now() - start < DURATION) {
      await sleep(PAUSE, ctx.signal)
      const blockStart = performance.now()
      block(ctx.params.blockMs)
      ctx.span('Main', blockStart, performance.now(), 'rendering the app')
    }
    const end = performance.now()
    await ctx.end()

    const drawn = (await chart.current!.stopRecording())
      .map((time) => time - performance.timeOrigin)
      .filter((time) => time >= start && time <= end)
    let worst = 0
    drawn.concat(end).reduce((previous, time) => {
      worst = Math.max(worst, time - previous)
      return time
    }, start)
    for (const time of drawn) ctx.mark('Chart', time, 'chart frame')
    return { chartFreeze: worst, chartFps: (drawn.length / (end - start)) * 1000 }
  })

  return (
    <div className="relative h-full px-4 py-3">
      <div ref={hostRef} role="img" aria-label="Live server metrics" className="relative h-full" />
      <div className="absolute top-3 right-4 flex gap-2">
        <Button variant="outline" size="sm" disabled={running} onClick={toggle}>{playing ? 'Pause' : 'Play'}</Button>
        <Button variant="outline" size="sm" disabled={running || !playing} onClick={() => block(600)}>
          Block for 600 ms
        </Button>
      </div>
      {!playing && <p className="absolute inset-x-0 top-1/2 text-center text-sm">Live chart paused</p>}
    </div>
  )
}

export const offscreenSlide: SlideDef = {
  id: 'offscreen-canvas',
  chapter: 'Web Workers',
  title: 'The live chart stutters whenever the app is busy',
  question: 'Can the chart keep moving while the rest of the page stalls?',
  problem: 'A monitoring dashboard draws a scrolling chart in requestAnimationFrame. The drawing is cheap, but it waits in line behind everything else on the main thread. Each time React renders a big table, the chart stops and then jumps.',
  fix: 'Pass the canvas to a worker with transferControlToOffscreen(). The worker has its own animation loop and its frames reach the screen without the main thread.',
  caveat: 'The main thread is as busy as before, as its longest frame shows. This protects the chart, not the rest of the page. The canvas can be handed over only once, and you have to forward pointer events, sizes and theme changes to the worker.',
  agent: {
    title: 'Draw in a worker',
    prompt: 'If a canvas has to keep moving while the main thread is busy, pass it to a worker with `transferControlToOffscreen()` and run the `requestAnimationFrame` loop there. This works only once per canvas and only before it has a context, so guard against effects that run twice, as in React Strict Mode. Forward sizes, device pixel ratio, pointer events and theme changes. The page itself stays as busy as before, so report the cause of that too.',
  },
  variants: {
    before: {
      label: 'draw on the main thread',
      file: 'chart.ts',
      code: `
const context = canvas.getContext('2d')

function loop() {
  drawChart(context)
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)`,
    },
    after: {
      label: 'draw in a worker',
      file: 'chart.ts and chart.worker.ts',
      code: `
// chart.ts
const offscreen = canvas.transferControlToOffscreen()
worker.postMessage({ canvas: offscreen }, [offscreen])

// chart.worker.ts
self.onmessage = ({ data: { canvas } }) => {
  const context = canvas.getContext('2d')

  function loop() {
    drawChart(context)
    requestAnimationFrame(loop) // Workers have it too.
  }
  requestAnimationFrame(loop)
}`,
    },
  },
  params: [{
    id: 'blockMs', label: 'How long the app is busy', initial: 200,
    options: [80, 200, 400].map((value) => ({ value, label: `App busy for ${value} ms at a time` })),
  }],
  metrics: [
    { key: 'chartFreeze', label: 'Longest chart freeze', unit: 'ms', better: 'lower' },
    { key: 'chartFps', label: 'Chart frame rate', unit: 'fps', better: 'higher' },
    { key: 'longestFrame', label: 'Longest main frame', unit: 'ms', better: 'lower' },
  ],
  Stage,
}
