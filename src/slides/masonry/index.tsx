import { meta } from './meta'
import { useEffect, useRef, useState } from 'react'
import { median, nextPaint } from '@/lib/bench/frames'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps } from '@/lib/bench/types'
import { formatMetric } from '@/lib/format'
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
  ...meta,
  question: 'How many times does the browser need to calculate the layout?',
  problem: 'For each review card, the app sets the width, reads the height and places the card in the shortest column. When the app reads offsetHeight right after a style change, the browser must calculate the layout again. This happens once per card.',
  fix: 'Set all the widths first. Then read all the heights. Finally, set all the positions. The browser calculates the layout on the first read and reuses it for the rest. Each card ends up in the same place.',
  caveat: 'If CSS grid, flexbox or columns can arrange the cards, skip the script. Calls to getBoundingClientRect() and getComputedStyle() or a read of scrollTop can also force layout. The graph assumes one layout per group of reads after writes. Use a DevTools trace to see the actual layout events.',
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
  Stage,
}
