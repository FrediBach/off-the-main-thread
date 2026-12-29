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
        spans.length = 0
        recorder = new FrameRecorder()
      },
      end() {
        endedAt ??= performance.now()
      },
      span(lane, start, end, label) {
        if (!recorder) return
        spans.push({ lane, start: start - recorder.origin, end: end - recorder.origin, label })
      },
    })
    if (!recorder) throw new Error('Scenario finished without calling begin().')
    endedAt ??= performance.now()

    // One more frame, so work done just before the end shows up as a long frame.
    await nextFrame()
    await nextFrame()
    recorder.stop()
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
