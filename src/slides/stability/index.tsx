import { meta } from './meta'
import type { SlideDef } from '@/lib/bench/types'
import { nextPaint } from '@/lib/bench/frames'
import { sleep } from '@/lib/bench/run'
import { DocumentDemo, observeFrame } from '../document-demo'

function Stage() {
  return <DocumentDemo title="Rail tickets · departure details" experiment={async (ctx, navigate) => {
    await ctx.begin()
    const height = ctx.variant === 'after' ? 88 : 0
    const win = await navigate(`
      <h1>Zürich → Bern</h1>
      <div id="slot" style="height:${height}px"></div>
      <section><p>InterCity · 57 minutes</p>
      <a href="#ticket">View ticket →</a></section>`)
    let score = 0
    const stop = observeFrame(win, 'layout-shift', (entry) => {
      const shift = entry as PerformanceEntry & { value: number; hadRecentInput: boolean }
      if (!shift.hadRecentInput) score += shift.value
    })
    const metrics: Record<string, number> = {}
    try {
      const link = win.document.querySelector('a')!
      const slot = win.document.getElementById('slot')!
      await nextPaint()
      const top = link.getBoundingClientRect().top
      await sleep(800, ctx.signal)
      ctx.mark('Screen', performance.now(), 'platform arrives')
      slot.style.height = '88px'
      slot.innerHTML = '<aside><strong>Platform 8</strong><br>Board in sector B</aside>'
      await nextPaint()
      await sleep(120, ctx.signal)
      metrics.distance = Math.abs(link.getBoundingClientRect().top - top)
    } finally {
      stop?.()
    }
    if (stop) metrics.shift = score
    return metrics
  }} />
}

export const stabilitySlide: SlideDef = {
  ...meta,
  question: 'Will the ticket link stay under your pointer?',
  problem: 'Platform details arrive 800 ms after the ticket page opens. The page inserts them above the ticket link and pushes it away from your pointer.',
  fix: 'Reserve space for the panel before the browser first paints the page. For responsive images, specify the original width and height. For embedded content, use aspect-ratio.',
  caveat: 'If the data never arrives, the space can stay empty. This score covers one group of layout shifts in this frame. Measure Cumulative Layout Shift (CLS) over a full page visit to include later updates.',
  variants: {
    before: {
      label: 'collapse the empty slot', file: 'ticket.css',
      code: `
.platform:empty {
  display: none;
}`,
    },
    after: {
      label: 'reserve the slot', file: 'ticket.css',
      code: `
.platform {
  min-height: 88px;
}`,
    },
  },
  Stage,
}
