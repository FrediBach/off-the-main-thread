import { meta } from './meta'
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { nextPaint } from '@/lib/bench/frames'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps, VariantId } from '@/lib/bench/types'
import { block } from '@/lib/busy'
import { Button } from '@/components/ui/button'

function Stage({ variant, running }: StageProps) {
  const [status, setStatus] = useState('Ready')
  const [timing, setTiming] = useState('')
  const button = useRef<HTMLButtonElement>(null)
  const manual = useRef<AbortController | null>(null)

  useEffect(() => {
    setStatus('Ready')
    setTiming('')
    return () => manual.current?.abort()
  }, [variant])

  useEffect(() => {
    if (!globalThis.PerformanceObserver?.supportedEntryTypes.includes('event')) return
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as PerformanceEventTiming[]) {
        if (entry.name !== 'click' || entry.target !== button.current) continue
        const wait = Math.round(entry.processingStart - entry.startTime)
        const handler = Math.round(entry.processingEnd - entry.processingStart)
        const paint = Math.max(0, Math.round(entry.startTime + entry.duration - entry.processingEnd))
        setTiming('Click · wait ' + wait + ' ms · handlers ' + handler + ' ms · to paint ≈ ' + paint + ' ms')
      }
    })
    const options = { type: 'event', durationThreshold: 16 }
    observer.observe(options)
    return () => observer.disconnect()
  }, [])

  async function run(version: VariantId, signal: AbortSignal) {
    const start = performance.now()
    flushSync(() => setStatus('Exporting…'))
    if (version === 'before') {
      block(160)
      setStatus('Download ready')
    }
    await nextPaint()
    const feedback = performance.now() - start
    if (version === 'after') {
      for (let i = 0; i < 20; i++) {
        if (signal.aborted) return feedback
        block(8)
        await nextPaint()
      }
      if (!signal.aborted) setStatus('Download ready')
      await nextPaint()
    }
    return feedback
  }

  useScenario(async (ctx) => {
    manual.current?.abort()
    setStatus('Ready')
    setTiming('')
    await ctx.begin()
    const feedback = await run(ctx.variant, ctx.signal)
    ctx.mark('Screen', performance.now(), 'export ready')
    return { feedback }
  })

  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 px-4 text-center">
      <h2 className="text-xl font-semibold">Quarterly report</h2>
      <Button ref={button} disabled={running || status === 'Exporting…'} onClick={() => {
        const job = (manual.current = new AbortController())
        setTiming('No click timing reported yet')
        void run(variant, job.signal)
      }}>Try export</Button>
      <strong className="text-signal" role="status">{status}</strong>
      <p className="text-sm text-muted-foreground">{timing || 'Try the button to see click timing in supported browsers.'}</p>
    </div>
  )
}

export const feedbackSlide: SlideDef = {
  ...meta,
  question: 'How soon can you tell the page heard your click?',
  problem: 'A report sets its status to Exporting and immediately does 160 ms of simulated work. The browser cannot show the update until the handler returns.',
  fix: 'Show feedback, give the browser a chance to paint and then work in short slices. Use “Try export” to see how long a real click waited before the handler, during it and until the next paint.',
  caveat: 'Finishing can take longer. Run measures scripted feedback at a paint opportunity. Real click timings are rounded and short events may be omitted. Page INP considers interactions across a visit.',
  library: {
    name: 'web-vitals',
    url: 'https://github.com/GoogleChrome/web-vitals#inpattribution',
    description: 'reports Interaction to Next Paint (INP) across a visit. Use onINP from web-vitals/attribution to see how much time went into input delay, processing and waiting for paint.',
  },
  variants: {
    before: {
      label: 'work before paint', file: 'export.ts',
      code: `
button.onclick = () => {
  showProgress()
  exportAllRows()
  showDownload()
}`,
    },
    after: {
      label: 'paint and slice', file: 'export.ts',
      code: `
button.onclick = async () => {
  showProgress()
  for (const batch of batches) {
    await new Promise(requestAnimationFrame)
    await new Promise(resolve => setTimeout(resolve))
    exportRows(batch)
  }
  showDownload()
}`,
    },
  },
  Stage,
}
