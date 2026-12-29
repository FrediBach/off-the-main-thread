import { memo, useEffect, useRef } from 'react'
import { measureFrameWork, median } from '@/lib/bench/frames'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps, VariantId } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'
import './styles.css'

const STEPS = 60
const PER_CARD = 5
const TASKS = ['Fix the login', 'Check invoices', 'Order chairs', 'Plan the workshop', 'Call the printer', 'Update the map']

const Cards = memo(({ count }: { count: number }) =>
  Array.from({ length: count }, (_, i) => (
    <article key={i} className="rounded-sm border p-2">
      <h3 className="truncate font-semibold">{TASKS[i % TASKS.length]}</h3>
      <p className="truncate text-muted-foreground"><b>{i + 1}</b> <i>open</i></p>
    </article>
  )),
)

function Stage({ variant, params }: StageProps) {
  const viewRef = useRef<HTMLDivElement>(null)
  const glowRef = useRef<HTMLDivElement>(null)

  /** The only difference between the two versions. */
  const targetOf = (version: VariantId) => (version === 'before' ? document.documentElement : glowRef.current!)

  const move = (version: VariantId, x: number, y: number) => {
    const { style } = targetOf(version)
    style.setProperty('--spot-x', `${x}px`)
    style.setProperty('--spot-y', `${y}px`)
  }

  useEffect(() => {
    const targets = [document.documentElement, glowRef.current!]
    return () => {
      for (const { style } of targets) {
        style.removeProperty('--spot-x')
        style.removeProperty('--spot-y')
      }
    }
  }, [variant])

  useScenario(async (ctx) => {
    const { clientWidth, clientHeight } = viewRef.current!
    move(ctx.variant, 0, clientHeight / 2)
    await ctx.begin()
    const work: number[] = []
    for (let i = 1; i <= STEPS; i++) {
      ctx.signal.throwIfAborted()
      const t = i / STEPS
      const { start, end } = await measureFrameWork(() =>
        move(ctx.variant, t * clientWidth, clientHeight * (0.5 + 0.35 * Math.sin(t * 9))),
      )
      ctx.span('Main', start, end, 'moving the spotlight')
      work.push(end - start)
    }
    await ctx.end()
    const target = targetOf(ctx.variant)
    return { work: median(work), slowest: Math.max(...work), inheriting: target.getElementsByTagName('*').length + 1 }
  })

  return (
    <div
      ref={viewRef}
      className="relative h-full overflow-hidden text-xs contain-strict"
      onPointerMove={(event) => {
        const box = event.currentTarget.getBoundingClientRect()
        move(variant, event.clientX - box.left, event.clientY - box.top)
      }}
    >
      <div ref={glowRef} className="spotlight-glow" />
      <div className="relative grid grid-cols-6 gap-2 p-4"><Cards count={params.elements / PER_CARD} /></div>
    </div>
  )
}

export const spotlightSlide: SlideDef = {
  id: 'css-variable-scope',
  chapter: 'Modern CSS',
  title: 'A spotlight restyles the whole page on every move',
  question: 'How many elements need to respond to a pointer move?',
  problem: 'A soft light follows the pointer across a task board. A script writes the position into two CSS variables on the root element. But custom properties are inherited, so with each move the browser has to update the style of every element on the page, although only one uses the values.',
  fix: 'Set the variables on the element that uses them. The CSS stays the same, and the browser has one element to update instead of thousands.',
  caveat: 'Variables on the root element are right for values that rarely change, such as theme colours. If a container has to carry a fast-changing value, register it with @property and inherits: false, so that its children are left out. They then no longer see the value either.',
  agent: {
    title: 'Scope CSS variables that change often',
    prompt: 'If a script updates a CSS custom property on every pointer move, scroll or frame, check where it is set. On `:root`, `body` or a large container, each change restyles all descendants, because custom properties are inherited. Set it on the element that uses it instead. If a container has to carry it, register it with `@property` and `inherits: false`, and confirm that no descendant reads it. Leave theme variables on `:root`. Compare the “Recalculate style” time and the number of affected elements in a trace.',
  },
  variants: {
    before: {
      label: 'variables on the root element',
      file: 'spotlight.ts',
      code: `
// .glow { transform: translate(var(--x), var(--y)) }

const root = document.documentElement

board.addEventListener('pointermove', (event) => {
  root.style.setProperty('--x', event.offsetX + 'px')
  root.style.setProperty('--y', event.offsetY + 'px')
})`,
    },
    after: {
      label: 'variables on the light itself',
      file: 'spotlight.ts',
      code: `
// .glow { transform: translate(var(--x), var(--y)) }

const glow = document.querySelector('.glow')

board.addEventListener('pointermove', (event) => {
  glow.style.setProperty('--x', event.offsetX + 'px')
  glow.style.setProperty('--y', event.offsetY + 'px')
})`,
    },
  },
  params: [{
    id: 'elements', label: 'Size of the page', initial: 10000,
    options: [2000, 10000, 30000].map((value) => ({ value, label: `${formatNumber(value)} elements` })),
  }],
  metrics: [
    { key: 'work', label: 'Work per move', unit: 'ms', better: 'lower' },
    { key: 'slowest', label: 'Slowest move', unit: 'ms', better: 'lower' },
    { key: 'inheriting', label: 'Elements that get the value', unit: '', better: 'lower' },
  ],
  Stage,
}
