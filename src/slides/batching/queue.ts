/** Refill a slot only after its reply. A rejection stops every producer. */
export async function feedBatches(
  count: number, size: number, limit: number, signal: AbortSignal,
  send: (from: number, end: number) => Promise<void>,
) {
  let next = 0
  let failed = false
  async function feed() {
    try {
      while (!failed && next < count) {
        signal.throwIfAborted()
        const from = next
        next += size
        await send(from, Math.min(next, count))
      }
    } catch (error) {
      failed = true
      throw error
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, Math.ceil(count / size)) }, feed))
}
