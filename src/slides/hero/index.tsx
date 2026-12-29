import { meta } from './meta'
import type { SlideDef } from '@/lib/bench/types'
import { nextPaint } from '@/lib/bench/frames'
import { sleep } from '@/lib/bench/run'
import { DocumentDemo, observeFrame } from '../document-demo'

function Stage() {
  return <DocumentDemo title="Reading list · featured article" experiment={async (ctx, navigate) => {
    const early = ctx.variant === 'after'
    const url = new URL('/og.jpg', location.href)
    url.searchParams.set('run', String(Date.now()))
    const img = `<img width="1200" height="630" alt="Off the main thread"
      style="display:block;width:100%;height:215px;object-fit:contain"
      fetchpriority="high" src="${url.href}">`
    await ctx.begin()
    const win = await navigate(`<h1>Featured article</h1><div id="hero">${early ? img : ''}</div>`)
    let lcp: number | undefined
    const stop = observeFrame(win, 'largest-contentful-paint', (entry) => { lcp = entry.startTime })
    const metrics: Record<string, number> = {}
    try {
      if (!early) {
        await sleep(500, ctx.signal)
        win.document.getElementById('hero')!.innerHTML = img
      }
      await win.document.images[0].decode()
      await nextPaint()
      const ready = win.performance.now()
      const request = win.performance.getEntriesByName(url.href)[0]
      metrics.ready = ready
      if (request) {
        metrics.start = request.startTime
        const offset = win.performance.timeOrigin - performance.timeOrigin
        ctx.span('Network', offset + request.startTime, offset + request.startTime + request.duration, 'image request')
      }
      // LCP entries can arrive after paint. Use the same observation period for both cases.
      await sleep(Math.max(150, 750 - ready), ctx.signal)
    } finally {
      stop?.()
    }
    if (lcp !== undefined) metrics.lcp = lcp
    return metrics
  }} />
}

export const heroSlide: SlideDef = {
  ...meta,
  question: 'When can the browser start fetching the main image?',
  problem: 'The app adds the main image to an article after startup. This demo simulates startup with a 500 ms delay. Even for a small file, the browser must wait for the image address before it can start the download.',
  fix: 'Put the image in the initial HTML. Both versions give the same file high priority. Only the time when the browser finds the image changes. Compare when the request starts and when the browser can paint the decoded image.',
  caveat: 'Each frame requests a fresh URL. Frame LCP shows the last candidate for Largest Contentful Paint during the demo. It may refer to text or have no value. On the full page, find out which element the browser reports. If you give many files high priority, the image loses its advantage.',
  variants: {
    before: {
      label: 'insert after startup', file: 'article.html',
      code: `
await startApp()
hero.innerHTML = '<img src="/cover.jpg" fetchpriority="high" width="1200" height="630" alt="Cover">'`,
    },
    after: {
      label: 'discover in HTML', file: 'article.html',
      code: `
<img src="/cover.jpg"
     width="1200" height="630"
     fetchpriority="high" alt="Cover">`,
    },
  },
  Stage,
}
