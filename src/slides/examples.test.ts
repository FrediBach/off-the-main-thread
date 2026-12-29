import { describe, expect, it, vi } from 'vitest'
import { autosaveSlide } from './autosave'
import type { Note } from './autosave/drawing'
import { PendingNote } from './autosave/storage'
import { ndjsonSlide } from './ndjson'
import { LineSplitter } from './ndjson/lines'
import { poolSlide } from './pool'
import { poolSize } from './pool/size'

const note: Note = { id: '1', kind: 'note', text: 'hello', x: 2, y: 3 }

describe('pending note', () => {
  it('the displayed batch retries aborted writes and clears only committed revisions', () => {
    const onShapeChange = vi.fn()
    const put = vi.fn()
    const offerRetry = vi.fn()
    const tx = { objectStore: () => ({ put }), oncomplete: vi.fn(), onabort: vi.fn() }
    const setup = new Function('store', 'db', 'offerRetry', 'document', 'setTimeout',
      `${autosaveSlide.variants.after.code}
return save`)
    const save = setup({ onShapeChange }, { transaction: () => tx }, offerRetry, new EventTarget(), vi.fn())
    const edit = onShapeChange.mock.calls[0][0]
    const moving = { ...note }
    edit(moving)
    edit({ ...note, id: '2' })
    save()
    tx.onabort()
    expect(offerRetry).toHaveBeenCalledWith(save)
    put.mockClear()
    save()
    expect(put).toHaveBeenCalledTimes(2)
    moving.x++
    edit(moving)
    tx.oncomplete()
    put.mockClear()
    save()
    expect(put.mock.calls).toEqual([[moving]])
  })

  it('keeps an aborted revision for retry, then drops it after commit', async () => {
    const pending = new PendingNote()
    pending.edit(note)
    const write = vi.fn().mockRejectedValueOnce(new Error('abort')).mockResolvedValue(undefined)
    await expect(pending.save(write)).rejects.toThrow('abort')
    await pending.save(write)
    await pending.save(write)
    expect(write.mock.calls).toEqual([[note], [note]])
  })

  it('does not clear an edit made while the previous revision was saving', async () => {
    const pending = new PendingNote()
    const moving = { ...note }
    pending.edit(moving)
    const write = vi.fn().mockResolvedValue(undefined)
    const first = pending.save(write)
    moving.x++
    pending.edit(moving)
    await first
    await pending.save(write)
    expect(write.mock.calls).toEqual([[note], [moving]])
  })
})

// Run the actual displayed loops with small, deterministic stand-ins for the browser APIs.
describe('worker examples', () => {
  it.each(['', '\n'])('publishes the final count and total with terminator %j', async (end) => {
    const code = ndjsonSlide.variants.after.code.replace("import { LineSplitter } from './lines'", '')
    const run = new Function('LineSplitter', 'fetch', 'self', 'performance', `return (async () => { ${code} })()`)
    const bytes = new TextEncoder().encode('{"name":"Zoë","price":1,"nights":2}\n{"name":"Müller","price":2,"nights":3}' + end)
    const stream = new ReadableStream({
      start(controller) {
        for (const byte of bytes) controller.enqueue(Uint8Array.of(byte))
        controller.close()
      },
    })
    const updates: unknown[] = []
    const worker = { postMessage: (data: unknown) => updates.push(structuredClone(data)) }
    await run(LineSplitter, () => new Response(stream), worker, { now: () => 0 })
    expect(updates).toMatchObject([
      { count: 1, revenue: 2, done: false },
      { count: 2, revenue: 8, done: true, rows: [{ name: 'Zoë' }, { name: 'Müller' }] },
    ])
  })

  it.each([[1, 1], [2, 1], [8, 7], [128, 48]])('bounds the pool and preserves input order on %i cores', async (cores, expected) => {
    const photos = Array.from({ length: 48 }, (_, i) => i + 1)
    const results: number[] = []
    const createWorker = vi.fn(() => ({
      async thumbnail(photo: number) {
        if (photo % 2) await Promise.resolve()
        return photo
      },
    }))
    const run = new Function('navigator', 'photos', 'createWorker', 'showAt', 'showErrorAt',
      `return (async () => { ${poolSlide.variants.after.code} })()`)
    await run({ hardwareConcurrency: cores }, photos, createWorker, (i: number, photo: number) => { results[i] = photo }, vi.fn())
    expect(poolSize(photos.length, cores)).toBe(expected)
    expect(createWorker).toHaveBeenCalledTimes(expected)
    expect(results).toEqual(photos)
  })
})
