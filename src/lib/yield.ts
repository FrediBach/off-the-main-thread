import { nextFrame } from './bench/frames'

/** Lets the browser handle input and paint, then continues ahead of other queued work. */
export const yieldToMain = (): Promise<void> =>
  // Typed as always present, but older browsers do not have it.
  (globalThis.scheduler as Scheduler | undefined)?.yield?.() ?? new Promise((resolve) => setTimeout(resolve))

/**
 * Resolves after the browser has painted. `scheduler.yield()` alone does not guarantee that:
 * Chrome resumes the caller ahead of rendering, so a tight loop can go without a frame for 100 ms or more.
 */
export async function afterNextPaint(): Promise<void> {
  await nextFrame()
  await yieldToMain()
}
