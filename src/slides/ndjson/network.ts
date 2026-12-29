/** 50 Mbit/s, and 80 ms until the first byte. */
const BYTES_PER_MS = 6250
const LATENCY = 80
const CHUNK = 64 * 1024

/** A real `Response` whose body arrives at the speed of a network. */
export function respondSlowly(bytes: Uint8Array<ArrayBuffer>, onEnd?: () => void): Response {
  const start = performance.now() + LATENCY
  let sent = 0
  const body = new ReadableStream<Uint8Array<ArrayBuffer>>({
    async pull(controller) {
      const next = Math.min(bytes.length, sent + CHUNK)
      // Everything the network had time to deliver by now, but at least one chunk.
      let arrived = 0
      while ((arrived = Math.floor((performance.now() - start) * BYTES_PER_MS)) < next) {
        await new Promise((resolve) => setTimeout(resolve, 4))
      }
      const end = Math.min(bytes.length, arrived)
      controller.enqueue(bytes.slice(sent, end))
      sent = end
      if (sent === bytes.length) {
        controller.close()
        onEnd?.()
      }
    },
  })
  return new Response(body)
}
