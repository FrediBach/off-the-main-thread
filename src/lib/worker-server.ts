/// <reference lib="webworker" />

/** Return this from a handler to move buffers back instead of copying them. */
export class Transfer<T> {
  constructor(
    readonly value: T,
    readonly buffers: Transferable[],
  ) {}
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Api = Record<string, (payload: any) => any>

export interface Request {
  id: number
  method: string
  payload: unknown
}

export type Response =
  | { id: number; ok: true; value: unknown; start: number; end: number }
  | { id: number; ok: false; error: string }

/** Each thread has its own `performance.now()` origin, so timestamps cross threads as absolute times. */
const absoluteNow = () => performance.timeOrigin + performance.now()

export function expose(api: Api) {
  const scope = self as unknown as DedicatedWorkerGlobalScope
  scope.addEventListener('message', async (event: MessageEvent<Request>) => {
    const start = absoluteNow()
    const { id, method, payload } = event.data
    try {
      const result = await api[method](payload)
      const [value, buffers] = result instanceof Transfer ? [result.value, result.buffers] : [result, []]
      const response: Response = { id, ok: true, value, start, end: absoluteNow() }
      scope.postMessage(response, buffers)
    } catch (error) {
      const response: Response = { id, ok: false, error: error instanceof Error ? error.message : String(error) }
      scope.postMessage(response)
    }
  })
}
