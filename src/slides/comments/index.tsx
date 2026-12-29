import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { measureFrameWork, median } from '@/lib/bench/frames'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps, VariantId } from '@/lib/bench/types'
import { formatMetric, formatNumber } from '@/lib/format'
import { discussionHtml, hideOffscreen } from './discussion'
import './styles.css'

const SCROLL_STEPS = 40

function Stage({ variant, params, running }: StageProps) {
  const viewRef = useRef<HTMLDivElement>(null)
  const observer = useRef<IntersectionObserver | null>(null)
  const [took, setTook] = useState<number | null>(null)

  const close = () => {
    observer.current?.disconnect()
    observer.current = null
    viewRef.current?.replaceChildren()
    setTook(null)
  }

  useEffect(() => close, [variant, params.comments])

  const open = async (html: string, active: VariantId) => {
    const view = viewRef.current!
    view.scrollTop = 0
    const { start, end } = await measureFrameWork(() => {
      view.classList.toggle('is-contained', active === 'after')
      view.innerHTML = html
      if (active === 'before') observer.current = hideOffscreen(view)
    })
    return { start, end }
  }

  useScenario(async (ctx) => {
    close()
    const html = discussionHtml(ctx.params.comments)
    await ctx.begin()
    const { start, end } = await open(html, ctx.variant)
    ctx.span('Main', start, end, 'opening the discussion')

    const view = viewRef.current!
    const work: number[] = []
    for (let i = 1; i <= SCROLL_STEPS; i++) {
      ctx.signal.throwIfAborted()
      const step = await measureFrameWork(() => (view.scrollTop = i * 160))
      ctx.span('Main', step.start, step.end, 'scrolling')
      work.push(step.end - step.start)
    }
    await ctx.end()
    setTook(end - start)
    return { opened: end - start, scrolling: median(work) }
  })

  const isOpen = took !== null
  const toggle = async () => {
    if (isOpen) return close()
    const { start, end } = await open(discussionHtml(params.comments), variant)
    setTook(end - start)
  }

  return (
    <div className="flex h-full flex-col text-sm">
      <div className="flex h-11 shrink-0 items-center justify-between border-b px-4">
        <span>{formatNumber(params.comments)} comments</span>
        <span className="flex items-center gap-3 text-muted-foreground">
          {isOpen && `Opened in ${formatMetric(took, 'ms')}`}
          <Button variant="outline" size="sm" disabled={running} onClick={() => void toggle()}>
            {isOpen ? 'Close discussion' : 'Open discussion'}
          </Button>
        </span>
      </div>
      <div ref={viewRef} tabIndex={0} aria-label="Discussion" className="comments min-h-0 flex-1 overflow-y-auto contain-strict" />
    </div>
  )
}

export const commentsSlide: SlideDef = {
  id: 'content-visibility',
  chapter: 'Modern CSS',
  title: 'The script that hides off-screen content is the slow part',
  question: 'How soon can you read the first comment?',
  problem: 'A discussion with thousands of comments opens slowly, so a script hides whatever is off screen. But comments differ in length, so the script has to lay out all of them first to reserve the right space. That is the very work it was meant to avoid.',
  fix: 'Set content-visibility: auto on blocks of 20 comments. The browser skips layout and paint for blocks that are not near the screen, and catches up as they scroll into view. contain-intrinsic-size gives it a rough height until it knows the real one.',
  caveat: 'Do not set it on every single comment: with 5,000 of them, each scroll step took about 11 ms instead of 0.4 ms in our test. All nodes still exist, so extremely long lists need the approach from “A long table”. The scrollbar can shift while heights are estimates. In return, find in page still finds every comment, which the script’s hidden ones prevent.',
  agent: {
    title: 'Skip off-screen rendering with CSS',
    prompt: 'On long pages of mostly static content, do not hide off-screen parts with a script. Set `content-visibility: auto` on blocks of about 20 items, not on every item, and give each block a realistic `contain-intrinsic-size` such as `auto 2000px`. Measure both opening and scrolling. If there are so many DOM nodes that creating them is the cost, render only the visible rows instead.',
  },
  variants: {
    before: {
      label: 'hide with a script',
      file: 'discussion.ts',
      code: `
// Lays out every comment to learn the heights.
const heights = blocks.map((block) => block.offsetHeight)

const observer = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    setHidden(target, !isIntersecting)
  }
}, { root: view, rootMargin: '300px' })

blocks.forEach((block, i) => {
  block.style.height = heights[i] + 'px'
  setHidden(block, true)
  observer.observe(block)
})`,
    },
    after: {
      label: 'content-visibility',
      file: 'discussion.css',
      code: `
/* One block holds 20 comments. */
.block {
  content-visibility: auto;
  contain-intrinsic-size: auto 2000px;
}`,
    },
  },
  params: [{
    id: 'comments', label: 'Number of comments', initial: 5000,
    options: [1000, 5000, 10000].map((value) => ({ value, label: `${formatNumber(value)} comments` })),
  }],
  metrics: [
    { key: 'opened', label: 'Time to open', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'scrolling', label: 'Work per scroll step', unit: 'ms', better: 'lower' },
  ],
  Stage,
}
