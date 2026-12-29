import { useCallback, useEffect, useRef } from 'react'
import type { Api, Request, Response, Transfer } from './worker-server'

type Unwrap<T> = Awaited<T> extends Transfer<infer V> ? V : Awaited<T>

export interface Reply<T> {
  value: T
  /** When the worker was busy with this call, as `performance.now()` values of this thread. */
  start: number
  end: number
  /** Main-thread time spent serialising the request and deserialising the reply. */
  sendMs: number
  receiveMs: number
  /** When the reply reached this thread. */
  receivedAt: number
}

interface Pending {
  resolve(reply: Reply<unknown>): void
  reject(reason: unknown): void
  sendMs: number
}

/** A small promise-based RPC over `postMessage`. */
export class WorkerClient<A extends Api> {
  private nextId = 0
  private pending = new Map<number, Pending>()

  constructor(readonly worker: Worker) {
    worker.addEventListener('message', (event: MessageEvent<Response>) => {
      const receivedAt = performance.now()
      const data = event.data // Deserialisation happens on first access.
      const receiveMs = performance.now() - receivedAt
      const call = this.pending.get(data.id)
      if (!call) return
      this.pending.delete(data.id)
      if (!data.ok) {
        call.reject(new Error(data.error))
        return
      }
      const { timeOrigin } = performance
      call.resolve({
        value: data.value,
        start: data.start - timeOrigin,
        end: data.end - timeOrigin,
        sendMs: call.sendMs,
        receiveMs,
        receivedAt,
      })
    })
    worker.addEventListener('error', (event) => {
      this.rejectAll(new Error(event.message || 'The worker failed to load.'))
    })
  }

  call<M extends keyof A & string>(
    method: M,
    payload: Parameters<A[M]>[0],
    transfer: Transferable[] = [],
  ): Promise<Reply<Unwrap<ReturnType<A[M]>>>> {
    return new Promise((resolve, reject) => {
      const id = this.nextId++
      const pending: Pending = { resolve: resolve as Pending['resolve'], reject, sendMs: 0 }
      this.pending.set(id, pending)
      const request: Request = { id, method, payload }
      const start = performance.now()
      try {
        this.worker.postMessage(request, transfer)
      } catch (error) {
        this.pending.delete(id)
        reject(error)
      }
      pending.sendMs = performance.now() - start
    })
  }

  terminate() {
    this.worker.terminate()
    this.rejectAll(new DOMException('The worker was terminated.', 'AbortError'))
  }

  private rejectAll(reason: unknown) {
    for (const call of this.pending.values()) call.reject(reason)
    this.pending.clear()
  }
}

/** Starts a worker with the component and terminates it on unmount. */
export function useWorkerClient<A extends Api>(create: () => Worker): () => WorkerClient<A> {
  const client = useRef<WorkerClient<A> | null>(null)
  const factory = useRef(create)
  const get = useCallback(() => (client.current ??= new WorkerClient<A>(factory.current())), [])
  useEffect(() => {
    get()
    return () => {
      client.current?.terminate()
      client.current = null
    }
  }, [get])
  return get
}
