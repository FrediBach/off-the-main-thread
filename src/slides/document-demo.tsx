import { useRef, useState } from 'react'
import { useScenario } from '@/lib/bench/scenario-context'
import type { ScenarioContext } from '@/lib/bench/types'

type DemoWindow = Window & typeof globalThis
type Navigate = (html: string) => Promise<DemoWindow>
type Experiment = (ctx: ScenarioContext, navigate: Navigate) => Promise<Record<string, number>>

/** Each run owns a new browsing context. Only pass trusted, local example markup. */
export function DocumentDemo({ title, experiment }: { title: string; experiment: Experiment }) {
  const host = useRef<HTMLDivElement>(null)
  const [started, setStarted] = useState(false)
  useScenario(async (ctx) => {
    setStarted(true)
    host.current!.replaceChildren()
    const navigate: Navigate = (html) => new Promise((resolve, reject) => {
      ctx.signal.throwIfAborted()
      const frame = document.createElement('iframe')
      frame.className = 'h-full w-full border-0'
      frame.title = title
      const complete = (error?: Error) => {
        clearTimeout(timer)
        ctx.signal.removeEventListener('abort', abort)
        frame.onload = null
        if (error) reject(error)
        else resolve(frame.contentWindow as DemoWindow)
      }
      const abort = () => complete(ctx.signal.reason)
      const timer = setTimeout(() => complete(new Error('The example page timed out. Try again.')), 8000)
      ctx.signal.addEventListener('abort', abort, { once: true })
      frame.onload = () => complete()
      frame.srcdoc = `<!doctype html><html lang="en"><meta charset="utf-8">
        <style>
          * { box-sizing: border-box }
          body { background: #202121; color: #f3f3ec; font: 16px/1.35 Helvetica, sans-serif; margin: 0; padding: 16px }
          h1 { font-size: clamp(18px, 4vw, 26px); margin: 0 0 10px }
          p { margin: 8px 0 }
          strong, a { color: #ff986b }
          aside { background: #373938; padding: 12px; border-radius: 4px }
        </style><body>${html}</body></html>`
      host.current!.replaceChildren(frame)
    })
    return experiment(ctx, navigate)
  })
  return (
    <div className="relative h-full">
      {!started && <div className="absolute inset-0 grid place-content-center gap-2 px-6 text-center">
        <strong>{title}</strong>
        <p className="text-sm text-muted-foreground">Run to open a fresh example page here.</p>
      </div>}
      <div ref={host} className="h-full" />
    </div>
  )
}

/** Observe inside the document, including events before its load event. */
export function observeFrame(win: DemoWindow, type: string, receive: (entry: PerformanceEntry) => void) {
  if (!win.PerformanceObserver?.supportedEntryTypes.includes(type)) return
  const observer = new win.PerformanceObserver((list) => list.getEntries().forEach(receive))
  observer.observe({ type, buffered: true })
  return () => {
    observer.takeRecords().forEach(receive)
    observer.disconnect()
  }
}
