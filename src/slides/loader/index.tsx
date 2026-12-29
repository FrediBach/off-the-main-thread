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
  id: 'loading-animation',
  chapter: 'Modern CSS',
  title: 'The loading animation freezes while the app is loading',
  question: 'Which bar keeps moving while the app starts?',
  problem: 'An app shows a moving bar while it starts. The bar is moved by a script, and starting up is exactly when the main thread is busiest. The bar gets stuck, and people think the app has crashed.',
  fix: 'Describe the movement with @keyframes and animate only transform or opacity. The browser hands such an animation to its compositor thread, which keeps it going however busy the page is.',
  caveat: 'Animating left, width or height in CSS does not help: those need layout on the main thread and freeze as well. Startup is not any faster either, it only looks alive. We filmed this slide during a 1.5 s block: the script’s bar stood still, the CSS bar showed 87 different pictures.',
  agent: {
    title: 'Animate on the compositor',
    prompt: 'Write loading indicators and other endless animations as CSS `@keyframes`, not with `requestAnimationFrame`. Animate only `transform` and `opacity`, and replace animated `left`, `top`, `width` or `height` with transforms. Respect `prefers-reduced-motion`. With playback enabled, block the main thread for a second and check whether the animation keeps moving. Report startup time separately and identify what keeps the main thread busy.',
  },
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
  params: [{
    id: 'blockMs', label: 'How long the app is busy', initial: 500,
    options: [100, 500, 1000].map((value) => ({ value, label: `Busy for ${value.toLocaleString('en')} ms at a time` })),
  }],
  metrics: [
    { key: 'stuck', label: 'Longest time the bar is stuck', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest main thread frame', unit: 'ms', better: 'lower' },
  ],
  Stage,
}
