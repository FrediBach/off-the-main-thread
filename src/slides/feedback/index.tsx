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
  question: 'How soon do you see a response to your click?',
  problem: 'When you click “Try export”, the app sets the status to “Exporting…”. The click handler then simulates 160 ms of work. The browser cannot show the new status until the handler returns.',
  fix: 'Set the status first. Give the browser a chance to paint it. Then do the work in short steps. Select “Try export” to compare the wait before the handler starts, the time it runs and the delay until the next paint.',
  caveat: 'The export can take longer overall. “Run” starts the export from a script and measures the delay until the browser can paint. The browser rounds real click times and may omit short events. Interaction to Next Paint (INP) covers interactions across the visit.',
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
