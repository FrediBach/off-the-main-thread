import { memo, useCallback, useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { measureFrameWork, median, nextPaint } from '@/lib/bench/frames'
import { sleep } from '@/lib/bench/run'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps } from '@/lib/bench/types'
import { block } from '@/lib/busy'
import { formatNumber } from '@/lib/format'
import './styles.css'

const STEPS = 60
const STEP = 23

const Tiles = memo(({ count }: { count: number }) =>
  Array.from({ length: count }, (_, i) => (
    <div key={i} className="tile grid h-20 place-content-center rounded-sm bg-heat-low">{i + 1}</div>
  )),
)

function Stage({ variant, params, running }: StageProps) {
  const viewRef = useRef<HTMLDivElement>(null)
  const progressRef = useRef<HTMLDivElement>(null)
  /** Times at which the script updated the effects. */
  const updates = useRef<number[]>([])

  /** All reads first, then writes, and only for tiles on screen. */
  const update = useCallback(() => {
    updates.current.push(performance.now())
    if (updates.current.length > 5000) updates.current = updates.current.slice(-1000)
    const view = viewRef.current!
    const { scrollTop, clientHeight, scrollHeight } = view
    const tiles = [...view.querySelectorAll<HTMLElement>('.tile')]
    const tops = tiles.map((tile) => tile.offsetTop - scrollTop)
    tiles.forEach((tile, i) => {
      if (tops[i] > clientHeight || tops[i] < -100) return
      const shown = Math.min(1, Math.max(0, (clientHeight - tops[i]) / 120))
      tile.style.opacity = String(shown)
      tile.style.transform = `translateY(${(1 - shown) * 30}px)`
    })
    progressRef.current!.style.transform = `scaleX(${scrollTop / (scrollHeight - clientHeight)})`
  }, [])

  useEffect(() => {
    if (variant === 'after') return
    const view = viewRef.current!
    update()
    view.addEventListener('scroll', update, { passive: true })
    return () => view.removeEventListener('scroll', update)
  }, [variant, params.tiles, update])

  useScenario(async (ctx): Promise<Record<string, number>> => {
    const view = viewRef.current!
    view.scrollTop = 0
    await ctx.begin()
    const work: number[] = []
    for (let i = 1; i <= STEPS; i++) {
      ctx.signal.throwIfAborted()
      // The script version responds to the scroll event, which fires at the start of the next frame.
      view.scrollTop = i * STEP
      const { start, end } = await measureFrame(view, ctx.variant === 'before')
      ctx.span('Main', start, end, 'scroll effects')
      work.push(end - start)
    }

    updates.current = []
    const busy = await scrollWhileBusy(view)
    ctx.span('Main', busy.start, busy.end, 'app is busy')
    await sleep(300, ctx.signal)
    await ctx.end()

    if (ctx.variant === 'after') return { work: median(work) }
    // The first update can come as late as after the block, so count from the start of the scroll.
    const times = [busy.scrolledAt, ...updates.current]
    for (const time of updates.current) ctx.mark('Effects', time, 'updated by script')
    return { work: median(work), stuck: Math.max(...times.slice(1).map((time, i) => time - times[i])) }
  })

  return (
    <div key={`${variant}-${params.tiles}`} className="gallery-frame flex h-full flex-col text-sm">
      <div className="h-1.5 shrink-0 bg-muted">
        <div ref={progressRef} className={`reading-progress h-full bg-foreground ${variant === 'after' ? 'is-css-progress' : ''}`} />
      </div>
      <div className="flex items-center justify-between px-4 py-2">
        <span>{formatNumber(params.tiles)} photos that fade in as you scroll</span>
        <Button variant="outline" size="sm" disabled={running} onClick={() => void scrollWhileBusy(viewRef.current!)}>
          Scroll while the app is busy
        </Button>
      </div>
      <div
        ref={viewRef}
        tabIndex={0}
        aria-label="Photo gallery"
        className={`gallery relative min-h-0 flex-1 overflow-y-auto px-4 pb-4 contain-strict ${variant === 'after' ? 'is-css' : ''}`}
      >
        <div className="grid grid-cols-6 gap-2"><Tiles count={params.tiles} /></div>
      </div>
    </div>
  )
}

/** Starts a smooth scroll, which the browser runs on its compositor thread, and then blocks the main thread. */
async function scrollWhileBusy(view: HTMLElement) {
  if (view.scrollTop + view.clientHeight * 2 > view.scrollHeight) view.scrollTop = 0
  await nextPaint()
  const scrolledAt = performance.now()
  view.scrollBy({ top: 1200, behavior: 'smooth' })
  await nextPaint()
  await nextPaint()
  const start = performance.now()
  block(700)
  return { scrolledAt, start, end: performance.now() }
}

/** Main-thread time of the frame that follows a scroll, starting with the scroll event if a listener handles it. */
async function measureFrame(view: HTMLElement, hasListener: boolean) {
  let eventStart = Infinity
  const onScroll = () => {
    eventStart = performance.now()
  }
  // Capturing on the parent runs before the listener on the element itself.
  if (hasListener) view.parentElement!.addEventListener('scroll', onScroll, { capture: true, once: true })
  const { start, end } = await measureFrameWork(() => {})
  return { start: Math.min(start, eventStart), end }
}

export const scrollingSlide: SlideDef = {
  id: 'scroll-effects',
  chapter: 'Modern CSS',
  title: 'Scroll effects lag behind the scrolling',
  question: 'Does the progress bar keep up with the photos?',
  problem: 'Photos fade in as they enter the screen, and a bar shows the progress. A scroll listener updates both. Browsers scroll on a separate thread, so the page moves on while the effects wait for the main thread. When it is busy, people scroll through empty space.',
  fix: 'Tie a CSS animation to the scroll position instead of to time. animation-timeline: scroll() follows the scroll area, view() follows an element’s way across the screen. With transform and opacity, the effect stays in step with the scrolling.',
  caveat: 'CSS is not cheaper on a free main thread: with 3,000 photos it took 10 ms per frame, a careful listener 2 ms. So animate a few things, not thousands. JavaScript cannot see what CSS does while the page is blocked, so we filmed it: in one second, the listener’s bar changed once at most, the CSS bar 56 times. Older browsers need a fallback behind @supports.',
  agent: {
    title: 'Drive scroll effects with CSS',
    prompt: 'Replace scroll listeners that only fade, move or scale elements with `animation-timeline: view()` or `scroll()`, and animate only `transform` and `opacity`. Declare `animation-timeline` after the `animation` shorthand, which resets it. Wrap it in `@supports (animation-timeline: view())`, so that content stays visible in other browsers, and turn it off for `prefers-reduced-motion`. Use it for a few elements, not for thousands.',
  },
  variants: {
    before: {
      label: 'scroll listener',
      file: 'gallery.ts',
      code: `
// All photos start with opacity 0.
gallery.addEventListener('scroll', () => {
  const { scrollTop } = gallery
  const tops = tiles.map((tile) => tile.offsetTop - scrollTop)

  tiles.forEach((tile, i) => {
    if (isOffscreen(tops[i])) return
    const shown = clamp((viewHeight - tops[i]) / 120, 0, 1)
    tile.style.opacity = shown
    tile.style.transform = \`translateY(\${(1 - shown) * 30}px)\`
  })
  bar.style.transform = \`scaleX(\${progress()})\`
}, { passive: true })`,
    },
    after: {
      label: 'scroll-driven animation',
      file: 'gallery.css',
      code: `
.tile {
  animation: reveal linear both;
  animation-timeline: view();
  animation-range: entry 0px entry 120px;
}

.progress-bar {
  animation: grow linear both;
  animation-timeline: scroll();
}

@keyframes reveal {
  from { opacity: 0; transform: translateY(30px); }
}

@keyframes grow {
  from { transform: scaleX(0); }
  to   { transform: scaleX(1); }
}`,
    },
  },
  params: [{
    id: 'tiles', label: 'Number of photos', initial: 1000,
    options: [120, 1000, 3000].map((value) => ({ value, label: `${formatNumber(value)} photos` })),
  }],
  metrics: [
    { key: 'stuck', label: 'Longest time effects are stuck', unit: 'ms', better: 'lower' },
    { key: 'work', label: 'Main thread work per frame', unit: 'ms', better: 'lower' },
  ],
  requires: 'scroll-timeline',
  Stage,
}
