import { FrameRecorder, nextFrame, nextPaint, summariseFrames } from './frames'
import type { Params, RunResult, Scenario, Span, VariantId } from './types'

/** Time for garbage collection and layout from the setup, or the previous run, to finish. */
const SETTLE = 200

export class DiscardedRunError extends Error {
  constructor() {
    super('The tab was in the background, so browsers paused its frames. Run it again.')
  }
}

export async function runScenario(
  scenario: Scenario,
  variant: VariantId,
  params: Params,
  signal: AbortSignal,
): Promise<RunResult> {
  let recorder: FrameRecorder | undefined
  let endedAt: number | undefined
  let wasHidden = document.hidden
  const spans: Span[] = []
  const onVisibility = () => {
    wasHidden ||= document.hidden
  }
  document.addEventListener('visibilitychange', onVisibility)

  const end = async () => {
    if (!recorder || endedAt !== undefined) return
    endedAt = performance.now()
    // Keep the whole gap containing the last work, then let the scenario tear down.
    await nextFrame()
    recorder.stop()
    signal.throwIfAborted()
  }

  try {
    const metrics = await scenario({
      variant,
      params,
      signal,
      async begin() {
        await nextPaint()
        await sleep(SETTLE, signal)
        await nextPaint()
        signal.throwIfAborted()
        recorder?.stop()
        endedAt = undefined
        spans.length = 0
        recorder = new FrameRecorder()
      },
      end,
      mark(lane, time, label) {
        if (!recorder) return
        const start = time - recorder.origin
        spans.push({ lane, start, end: start, label, point: true })
      },
      span(lane, start, end, label) {
        if (!recorder) return
        spans.push({ lane, start: start - recorder.origin, end: end - recorder.origin, label })
      },
    })
    await end()
    if (!recorder || endedAt === undefined) throw new Error('Scenario finished without calling begin().')
    signal.throwIfAborted()
    if (wasHidden) throw new DiscardedRunError()

    const duration = endedAt - recorder.origin
    const frames = recorder.frames.filter((f) => f.start <= duration)
    return {
      variant,
      frames,
      spans,
      duration,
      metrics: { total: duration, ...summariseFrames(frames), ...metrics },
    }
  } finally {
    recorder?.stop()
    document.removeEventListener('visibilitychange', onVisibility)
  }
}

/** Abortable sleep for scripted scenarios. */
export function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted()
    const onAbort = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal.addEventListener('abort', onAbort, { once: true })
  })
}
