import type { Frame } from './types'

/** Threshold for gaps between animation callbacks. A gap can include several tasks. */
export const LONG_FRAME = 50

/** Resolves on the next animation frame, or soon after if the tab is hidden and frames are paused. */
export function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (document.hidden) {
      setTimeout(resolve, 16)
      return
    }
    const done = () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('visibilitychange', done)
      resolve()
    }
    const raf = requestAnimationFrame(done)
    document.addEventListener('visibilitychange', done)
  })
}

/** Resolves once the frame that contains the current DOM changes has been produced. */
export async function nextPaint(): Promise<void> {
  await nextFrame()
  await new Promise<void>((resolve) => {
    const channel = new MessageChannel()
    channel.port1.onmessage = () => {
      channel.port1.close()
      resolve()
    }
    channel.port2.postMessage(null)
  })
}

/**
 * Applies a change inside a frame and resolves to the main-thread time that frame took:
 * script, style, layout and paint. Unlike a frame's length, this excludes waiting for the display.
 */
export async function measureFrameWork(change: () => void): Promise<{ start: number; end: number }> {
  await nextFrame()
  const start = performance.now()
  change()
  await new Promise<void>((resolve) => {
    const channel = new MessageChannel()
    channel.port1.onmessage = () => {
      channel.port1.close()
      resolve()
    }
    channel.port2.postMessage(null)
  })
  return { start, end: performance.now() }
}

export class FrameRecorder {
  readonly origin = performance.now()
  readonly frames: Frame[] = []
  private last = this.origin
  private raf = requestAnimationFrame(this.tick.bind(this))

  private tick() {
    const now = performance.now()
    this.frames.push({ start: this.last - this.origin, duration: now - this.last })
    this.last = now
    this.raf = requestAnimationFrame(this.tick.bind(this))
  }

  stop() {
    cancelAnimationFrame(this.raf)
  }
}

export function summariseFrames(frames: Frame[]) {
  let longestFrame = 0
  let blocked = 0
  for (const { duration } of frames) {
    longestFrame = Math.max(longestFrame, duration)
    blocked += Math.max(0, duration - LONG_FRAME)
  }
  return { longestFrame, blocked }
}

export function median(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}
