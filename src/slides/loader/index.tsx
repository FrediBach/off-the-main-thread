import { meta } from './meta'
import { useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { sleep } from '@/lib/bench/run'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps } from '@/lib/bench/types'
import { usePlayback } from '@/lib/use-playback'
import { block } from '@/lib/busy'
import './styles.css'

const PERIOD = 1600
const DURATION = 3000
const PAUSE = 150

function Stage({ variant, running }: StageProps) {
  const { playing, toggle } = usePlayback(running)
  const barRef = useRef<HTMLDivElement>(null)
  /** Times at which the script moved the bar. */
  const moves = useRef<number[]>([])

  useEffect(() => {
    if (!playing || variant === 'after') return
    const bar = barRef.current!
    let raf = requestAnimationFrame(function move() {
      const now = performance.now()
      bar.style.transform = `translateX(${-100 + ((now % PERIOD) / PERIOD) * 500}%)`
      moves.current.push(now)
      if (moves.current.length > 5000) moves.current = moves.current.slice(-1000)
      raf = requestAnimationFrame(move)
    })
    return () => {
      cancelAnimationFrame(raf)
      bar.style.transform = ''
    }
  }, [variant, playing])

  useScenario(async (ctx): Promise<Record<string, number>> => {
    await ctx.begin()
    moves.current = []
    const start = performance.now()
    while (performance.now() - start < DURATION) {
      await sleep(PAUSE, ctx.signal)
      const blockStart = performance.now()
      block(ctx.params.blockMs)
      ctx.span('Main', blockStart, performance.now(), 'starting the app')
    }
    const times = moves.current
    moves.current = []
    await ctx.end()
    for (const time of times) ctx.mark('Loader', time, 'moved by script')
    if (ctx.variant === 'after') return {}
    const gaps = times.slice(1).map((time, i) => time - times[i])
    return { stuck: Math.max(...gaps) }
  })

  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-3 text-sm sm:gap-6 sm:px-10">
      <p className="text-base font-semibold">Loading your workspace</p>
      <div className={playing && variant === 'after' ? 'loader is-css w-full max-w-md' : 'loader w-full max-w-md'} role="img" aria-label="Loading animation">
        <div ref={barRef} />
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="outline" size="sm" disabled={running} onClick={toggle}>{playing ? 'Pause' : 'Play'}</Button>
        <Button variant="outline" size="sm" disabled={running || !playing} onClick={() => setTimeout(() => block(1500), 100)}>
          Block for 1,500 ms
        </Button>
      </div>
      <p className="max-w-[58ch] text-center text-muted-foreground">
        {variant === 'before'
          ? 'Each movement is a script call on the main thread.'
          : 'The browser’s compositor thread moves the bar. JavaScript cannot measure that, so trust your eyes, not the graph.'}
      </p>
    </div>
  )
}

export const loaderSlide: SlideDef = {
  ...meta,
  question: 'Which bar keeps moving while the app starts?',
  problem: 'A script moves a bar while the app starts. Startup keeps the main thread busy, so the script cannot move the bar. The app looks as if it crashed.',
  fix: 'Define the movement with @keyframes. Animate only transform or opacity. The browser can run this animation on its compositor thread even when the main thread is busy.',
  caveat: 'Changes to left, width or height still need layout on the main thread, so those animations freeze too. The app takes just as long to start. We filmed a 1.5 s pause. The script could not move its bar, but the CSS bar showed 87 distinct frames.',
  variants: {
    before: {
      label: 'moved by a script',
      file: 'loader.ts',
      code: `
function move(now: number) {
  const progress = (now % 1600) / 1600
  bar.style.transform = \`translateX(\${progress * 500 - 100}%)\`
  requestAnimationFrame(move) // Waits for the main thread.
}
requestAnimationFrame(move)`,
    },
    after: {
      label: 'CSS keyframes',
      file: 'loader.css',
      code: `
.bar {
  animation: slide 1.6s linear infinite;
}

/* Only transform and opacity run off the main thread. */
@keyframes slide {
  from { transform: translateX(-100%); }
  to   { transform: translateX(400%); }
}`,
    },
  },
  Stage,
}
