import { useEffect, useRef } from 'react'
import { watchVisibility } from '@/lib/visibility'
import { usePlayback } from '@/lib/use-playback'
import { LONG_FRAME } from '@/lib/bench/frames'
import { formatNumber } from '@/lib/format'
import { themeColor } from '@/lib/theme'
import { fitCanvas } from '@/lib/use-size'

const WINDOW = 6000
const CAP = 250

/**
 * The main thread's last six seconds. Every frame is a block as wide and as tall as it
 * took to produce, so a smooth page is a thin line and a frozen one is a wall.
 */
export function FrameMonitor({ large, running = false }: { large?: boolean; running?: boolean }) {
  const { playing, toggle } = usePlayback(running)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const readoutRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!playing) return
    const canvas = canvasRef.current!
    const context = canvas.getContext('2d')!
    const frames: { end: number; duration: number }[] = []
    let last = performance.now()
    let shown = ''
    // Measured only on resize. Reading layout in every frame would slow down the page being measured.
    let size = fitCanvas(canvas)
    const observer = new ResizeObserver(() => {
      size = fitCanvas(canvas)
    })
    observer.observe(canvas)
    let raf = 0
    function draw() {
      const now = performance.now()
      const duration = now - last
      last = now
      // Browsers pause frames in background tabs. That gap is not jank.
      if (duration < WINDOW) frames.push({ end: now, duration })
      while (frames.length > 0 && frames[0].end < now - WINDOW) frames.shift()

      const { width, height, ratio } = size
      const x = (time: number) => width - ((now - time) / WINDOW) * width
      const y = (ms: number) => (Math.min(ms, CAP) / CAP) * (height - ratio)
      context.clearRect(0, 0, width, height)
      context.fillStyle = themeColor(large ? 'input' : 'grid')
      context.fillRect(0, height - y(LONG_FRAME), width, ratio)
      let worst = 0
      for (const frame of frames) {
        worst = Math.max(worst, frame.duration)
        context.fillStyle = themeColor(frame.duration <= LONG_FRAME ? 'ring' : large ? 'signal' : 'foreground')
        const left = x(frame.end - frame.duration)
        const h = Math.max(ratio, y(frame.duration))
        context.fillRect(left, height - h, Math.max(1, x(frame.end) - left - 1), h)
      }
      const text = formatNumber(Math.round(worst))
      if (text !== shown && readoutRef.current) readoutRef.current.textContent = shown = text
      raf = requestAnimationFrame(draw)
    }
    const stop = watchVisibility(canvas, (active) => {
      cancelAnimationFrame(raf)
      last = performance.now()
      if (active) raf = requestAnimationFrame(draw)
    })
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
      stop()
    }
  }, [large, playing])

  // The canvas is taken out of the flow, because its backing store would otherwise set the height it is measured by.
  const canvas = (
    <>
      <canvas ref={canvasRef} className="absolute inset-0 size-full" role="img" aria-label="Frame times over the last six seconds" />
      {!running && (
        <button
          className="absolute top-0 right-0 bg-card px-1 text-xs underline motion-safe:hidden"
          onClick={toggle}
        >
          {playing ? 'Pause' : 'Play'} frames
        </button>
      )}
    </>
  )

  if (large)
    return (
      <div className="flex flex-1 flex-col px-5 pt-4 pb-3">
        <div className="text-sm text-muted-foreground">Worst frame in the last 6 seconds</div>
        <div className="mt-1 text-[4rem] leading-none tracking-[-0.055em]">
          <span ref={readoutRef}>—</span>
          <span className="ml-2 text-xl tracking-normal text-muted-foreground">ms</span>
        </div>
        <div className="relative mt-3 min-h-28 flex-1">{canvas}</div>
        <div className="mt-2 flex justify-between gap-4 border-t pt-2 text-xs text-muted-foreground">
          <span>Main thread, {playing ? 'live' : 'paused'}</span>
          <span className="flex items-center gap-2">
            <span className="size-2 bg-signal" />
            Frame over {LONG_FRAME} ms
          </span>
        </div>
      </div>
    )

  return (
    <div className="flex flex-1 gap-4 border-t px-4 py-2">
      <div className="w-32 shrink-0 self-end text-xs leading-snug text-muted-foreground">
        <div className="font-medium text-foreground">Main thread, {playing ? 'live' : 'paused'}</div>
        Worst frame <span className="text-foreground"><span ref={readoutRef}>—</span> ms</span>
      </div>
      <div className="relative min-h-9 flex-1">{canvas}</div>
    </div>
  )
}
