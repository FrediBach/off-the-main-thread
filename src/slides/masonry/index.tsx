import { useEffect, useRef, useState } from 'react'
import { median, nextPaint } from '@/lib/bench/frames'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps } from '@/lib/bench/types'
import { formatMetric, formatNumber } from '@/lib/format'
import { createCards, layOutBatched, layOutInterleaved } from './layout'

const MIN = 40
/** Someone dragging the window narrower and wider again. */
const DRAG = [95, 85, 75, 65, 55, 50, 60, 70, 80, 90, 100]
const columnsFor = (width: number) => Math.max(2, Math.floor(width / 130))

function Stage({ variant, params, running }: StageProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const cards = useRef<HTMLElement[]>([])
  const [percent, setPercent] = useState(100)
  const [took, setTook] = useState<number | null>(null)

  const layOut = (next: number, active = variant) => {
    const width = Math.floor((hostRef.current!.clientWidth * next) / 100)
    const start = performance.now()
    ;(active === 'before' ? layOutInterleaved : layOutBatched)(cards.current, columnsFor(width), width)
    const end = performance.now()
    setPercent(next)
    setTook(end - start)
    return { start, end }
  }

  useEffect(() => {
    const host = hostRef.current!
    cards.current = createCards(host, params.cards)
    layOutBatched(cards.current, columnsFor(host.clientWidth), host.clientWidth)
    setPercent(100)
    setTook(null)
  }, [params.cards])

  useScenario(async (ctx) => {
    await ctx.begin()
    const times: number[] = []
    for (const next of DRAG) {
      ctx.signal.throwIfAborted()
      const { start, end } = layOut(next, ctx.variant)
      times.push(end - start)
      ctx.span('Main', start, end, 'laying out cards')
      await nextPaint()
    }
    return { step: median(times), layouts: ctx.variant === 'before' ? ctx.params.cards : 1 }
  })

  return (
    <div className="flex h-full flex-col px-4 py-3 text-sm">
      <div className="min-h-0 flex-1 overflow-y-auto contain-strict" tabIndex={0} aria-label="Customer reviews">
        <div
          ref={hostRef}
          className="relative [&>div]:absolute [&>div]:rounded-sm [&>div]:bg-heat-low [&>div]:px-2 [&>div]:py-1.5 [&>div]:text-xs"
        />
      </div>
      <label className="mt-3 flex items-center gap-3">
        Window width
        <input
          type="range"
          min={MIN}
          max={100}
          value={percent}
          disabled={running}
          onChange={(event) => layOut(Number(event.target.value))}
          className="flex-1 accent-foreground"
        />
        <span className="w-36 text-right text-muted-foreground">
          {percent}%{took !== null && `, took ${formatMetric(took, 'ms')}`}
        </span>
      </label>
    </div>
  )
}

export const masonrySlide: SlideDef = {
  id: 'layout-thrashing',
  chapter: 'Main thread',
  title: 'A wall of cards stutters when the window is resized',
  question: 'How much work can a different order of reads and writes save?',
  problem: 'A review wall gives each card a width, reads its height and places it in the shortest column. Reading offsetHeight right after changing a style makes the browser recalculate the layout on the spot, to give a correct answer. The loop does that once per card.',
  fix: 'Split the loop: write all widths, read all heights, then write all positions. The first read triggers one layout, and the other reads reuse it. The cards end up in exactly the same places.',
  caveat: 'If CSS grid, flexbox or columns can do the job, use them and skip the script. getBoundingClientRect(), scrollTop and getComputedStyle() can force a layout too. The graph estimates one layout per group of reads after writes. Check actual layout events in a DevTools trace.',
  agent: {
    title: 'Batch layout reads and writes',
    prompt: 'Look for loops that change styles or the DOM and then read `offsetHeight`, `getBoundingClientRect()`, `scrollTop` or `getComputedStyle()`. Check first whether grid, flexbox or columns can replace the script. If not, split the loop into phases: all writes that affect size, then all reads, then all position writes. Confirm in a performance trace that the repeated forced reflows are gone.',
  },
  variants: {
    before: {
      label: 'write and read in turn',
      file: 'masonry.ts',
      code: `
for (const card of cards) {
  card.style.width = cardWidth
  const height = card.offsetHeight // Forces a layout.
  place(card, height) // Makes that layout outdated.
}`,
    },
    after: {
      label: 'all reads, then all writes',
      file: 'masonry.ts',
      code: `
for (const card of cards) {
  card.style.width = cardWidth
}

// Only the first read forces a layout.
const heights = cards.map((card) => card.offsetHeight)

cards.forEach((card, i) => place(card, heights[i]))`,
    },
  },
  params: [{
    id: 'cards', label: 'Number of cards', initial: 1000,
    options: [300, 1000, 2000].map((value) => ({ value, label: `${formatNumber(value)} cards` })),
  }],
  metrics: [
    { key: 'step', label: 'Median resize step', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'layouts', label: 'Estimated layouts per step', unit: '', better: 'lower' },
  ],
  Stage,
}
