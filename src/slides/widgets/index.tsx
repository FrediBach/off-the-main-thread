import { type ReactNode, memo, useLayoutEffect, useRef, useState } from 'react'
import { median, nextPaint } from '@/lib/bench/frames'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'
import './styles.css'

const WIDE = 200
const SMALL = 110
const DRAG = [92, 84, 76, 68, 60, 52, 60, 68, 76, 84, 92, 100]
const NAMES = ['Revenue', 'Orders', 'Visitors', 'Returns', 'Stock', 'Tickets']

const Content = ({ index }: { index: number }): ReactNode => (
  <>
    <div className="chart" />
    <div>
      <div className="truncate font-semibold">{NAMES[index % NAMES.length]}</div>
      <div className="details truncate">Last 30 days</div>
    </div>
  </>
)

/** The hook most React codebases have in some form. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

let renders = 0

const MeasuredWidget = memo(function MeasuredWidget({ index }: { index: number }) {
  const [ref, width] = useWidth()
  renders++
  const size = width >= WIDE ? 'is-wide' : width < SMALL ? 'is-small' : ''
  return (
    <div ref={ref} className="widget-slot">
      <div className={`widget ${size}`}><Content index={index} /></div>
    </div>
  )
})

const CssWidget = memo(function CssWidget({ index }: { index: number }) {
  renders++
  return (
    <div className="widget-slot is-container">
      <div className="widget"><Content index={index} /></div>
    </div>
  )
})

/** Counts widgets whose layout does not fit their current width. Works for both versions. */
function countWrong(host: HTMLElement): number {
  let wrong = 0
  for (const slot of host.children) {
    const width = slot.getBoundingClientRect().width
    const isWide = getComputedStyle(slot.firstElementChild!).gridTemplateColumns.includes(' ')
    const isSmall = getComputedStyle(slot.querySelector('.details')!).display === 'none'
    if (isWide !== width >= WIDE || isSmall !== width < SMALL) wrong++
  }
  return wrong
}

function Stage({ variant, params, running }: StageProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [percent, setPercent] = useState(100)
  const Widget = variant === 'before' ? MeasuredWidget : CssWidget

  const resize = (next: number) => {
    hostRef.current!.style.width = `${next}%`
  }

  useScenario(async (ctx) => {
    resize(100)
    setPercent(100)
    await ctx.begin()
    renders = 0
    const host = hostRef.current!
    const times: number[] = []
    let wrong = 0
    for (const next of DRAG) {
      ctx.signal.throwIfAborted()
      const start = performance.now()
      resize(next)
      await nextPaint()
      let end = performance.now()
      const wrongNow = countWrong(host)
      wrong += wrongNow
      while (countWrong(host) > 0) {
        await nextPaint()
        end = performance.now()
      }
      times.push(end - start)
      ctx.span('Main', start, end, 'resizing widgets')
      await nextPaint()
    }
    await ctx.end()
    return { settled: median(times), wrong, renders }
  })

  return (
    <div className="flex h-full flex-col px-4 py-3 text-sm">
      <div className="min-h-0 flex-1 overflow-y-auto contain-strict" tabIndex={0} aria-label="Dashboard widgets">
        <div ref={hostRef} className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,3fr)] gap-2 text-xs">
          {Array.from({ length: params.widgets }, (_, i) => <Widget key={i} index={i} />)}
        </div>
      </div>
      <label className="mt-3 flex items-center gap-3">
        Window width
        <input
          type="range"
          min={40}
          max={100}
          value={percent}
          disabled={running}
          onChange={(event) => {
            setPercent(Number(event.target.value))
            resize(Number(event.target.value))
          }}
          className="flex-1 accent-foreground"
        />
        <span className="w-12 text-right text-muted-foreground">{percent}%</span>
      </label>
    </div>
  )
}

export const widgetsSlide: SlideDef = {
  id: 'container-queries',
  chapter: 'Modern CSS',
  title: 'Dashboard widgets flash the wrong layout on resize',
  question: 'Can you spot a layout change after the resize?',
  problem: 'Widgets adapt to the space they get, not to the window, so each one uses a hook that observes its own width. But the browser reports a new width only after layout, and React renders after that. So one frame shows widgets in a layout that no longer fits.',
  fix: 'Make each slot a container and write the breakpoints as @container rules. The browser picks the right layout while it does the layout anyway. The first frame is already right, and React has nothing to do.',
  caveat: 'This is about correct frames and less code more than speed. One shared observer that only toggles classes is about as fast as CSS in our tests. A container query can change styles only. To render different content, you still need the width in JavaScript.',
  agent: {
    title: 'Use container queries for layout',
    prompt: 'If a component measures its own width with `ResizeObserver` only to choose a layout, use `@container` rules instead. Put `container-type: inline-size` on a wrapper, because an element cannot query itself. Then remove the observer and the state. Keep measuring in JavaScript only where the width decides which content is rendered, not how it looks.',
  },
  variants: {
    before: {
      label: 'measure with a hook',
      file: 'widget.tsx',
      code: `
function Widget(props) {
  const ref = useRef(null)
  const [width, setWidth] = useState(0)

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      // Renders again, after this frame is painted.
      setWidth(entry.contentRect.width)
    })
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])

  const size = width >= 200 ? 'is-wide' : width < 110 ? 'is-small' : ''
  return <div ref={ref}><Card className={size} {...props} /></div>
}`,
    },
    after: {
      label: 'container queries',
      file: 'widget.css',
      code: `
.widget-slot {
  container-type: inline-size;
}

@container (width >= 200px) {
  .widget {
    grid-template-columns: 5rem 1fr;
  }
}

@container (width < 110px) {
  .widget .details {
    display: none;
  }
}`,
    },
  },
  params: [{
    id: 'widgets', label: 'Number of widgets', initial: 400,
    options: [40, 400, 1200].map((value) => ({ value, label: `${formatNumber(value)} widgets` })),
  }],
  metrics: [
    { key: 'settled', label: 'Resize to correct layout', unit: 'ms', better: 'lower' },
    { key: 'wrong', label: 'Wrong layouts shown', unit: '', better: 'lower' },
    { key: 'renders', label: 'Component renders', unit: '', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
  ],
  Stage,
}
