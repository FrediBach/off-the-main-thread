import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { measureFrameWork, median } from '@/lib/bench/frames'
import { sleep } from '@/lib/bench/run'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps, VariantId } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'
import { fitCanvas } from '@/lib/use-size'
import { themeColor, useIsDark } from '@/lib/theme'
import { BOARD_HEIGHT, BOARD_WIDTH, type Note, type Shape, createDrawing } from './drawing'
import { ShapeStore, removeDemoData, saveEverything } from './storage'

const STEPS = 90
const PAUSE = 300
const kilobytes = (characters: number) => characters / 1000

function drawStrokes(canvas: HTMLCanvasElement, shapes: Shape[]) {
  const { width, height } = fitCanvas(canvas)
  const context = canvas.getContext('2d')!
  context.setTransform(width / BOARD_WIDTH, 0, 0, height / BOARD_HEIGHT, 0, 0)
  context.clearRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT)
  context.strokeStyle = themeColor('heat-low')
  for (const shape of shapes) {
    if (shape.kind !== 'stroke') continue
    context.lineWidth = shape.width / 2
    context.beginPath()
    for (let i = 0; i < shape.points.length; i += 3) context.lineTo(shape.points[i], shape.points[i + 1])
    context.stroke()
  }
}

function Stage({ variant, params, running }: StageProps) {
  const shapes = useMemo(() => createDrawing(params.kilobytes), [params.kilobytes])
  const note = shapes[0] as Note
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const noteRef = useRef<HTMLDivElement>(null)
  const store = useRef<Promise<ShapeStore> | null>(null)
  const timer = useRef(0)
  /** What has been saved since the run began, or the slide opened. */
  const saved = useRef({ characters: 0, times: 0, at: 0 })
  const [status, setStatus] = useState('')
  const dark = useIsDark()

  useEffect(() => drawStrokes(canvasRef.current!, shapes), [shapes, dark])

  const openStore = useCallback(() => (store.current ??= ShapeStore.open()), [])
  const cleanUp = useCallback(async () => {
    clearTimeout(timer.current)
    const open = store.current
    store.current = null
    await open?.then((opened) => opened.close(), () => {})
    removeDemoData()
  }, [])
  useEffect(() => {
    saved.current = { characters: 0, times: 0, at: 0 }
    setStatus('')
    return () => void cleanUp()
  }, [cleanUp, variant, shapes])

  const onSaved = (characters: number) => {
    saved.current = { characters: saved.current.characters + characters, times: saved.current.times + 1, at: performance.now() }
  }
  const showSaved = () =>
    setStatus(`Saved ${formatNumber(saved.current.times)}×, ${formatNumber(kilobytes(saved.current.characters))} KB written`)

  const saveNote = async () => {
    const opened = await openStore()
    await opened.save(note)
    onSaved(JSON.stringify(note).length)
  }

  /** Moves the note and saves, the way each version does it. */
  const moveTo = (version: VariantId, x: number, y: number, afterSave?: () => void) => {
    note.x = x
    note.y = y
    noteRef.current!.style.transform = `translate(${x}px, ${y}px)`
    if (version === 'before') {
      onSaved(saveEverything(shapes))
      afterSave?.()
      return
    }
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      saveNote().then(afterSave, () => setStatus('Saving failed'))
    }, PAUSE)
  }

  useScenario(async (ctx) => {
    const board = canvasRef.current!
    clearTimeout(timer.current)
    setStatus('')
    try {
      // Opening the database is not timed.
      if (ctx.variant === 'after') await openStore()
      noteRef.current!.style.transform = 'translate(0, 80px)'
      await ctx.begin()
      saved.current = { characters: 0, times: 0, at: 0 }

      const work: number[] = []
      for (let i = 1; i <= STEPS; i++) {
        ctx.signal.throwIfAborted()
        const t = i / STEPS
        const { start, end } = await measureFrameWork(() =>
          moveTo(ctx.variant, t * (board.clientWidth - 130), 80 + Math.sin(t * 8) * 60),
        )
        ctx.span('Main', start, end, ctx.variant === 'before' ? 'moving and saving' : 'moving')
        work.push(end - start)
      }
      const lastMove = performance.now()
      while (saved.current.times === 0) await sleep(5, ctx.signal)
      const { characters, times, at } = saved.current
      ctx.end()
      showSaved()
      return { work: median(work), slowest: Math.max(...work), written: kilobytes(characters), saves: times, savedAfter: Math.max(0, at - lastMove) }
    } finally {
      await cleanUp()
    }
  })

  return (
    <div className="flex h-full flex-col text-sm">
      <div className="flex justify-between border-b px-4 py-2">
        <span>{formatNumber(shapes.length - 1)} pen strokes and a note to drag</span>
        <span className="text-muted-foreground">{status || 'Nothing saved yet'}</span>
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <canvas ref={canvasRef} role="img" aria-label="Drawing" className="absolute inset-0 size-full" />
        <div
          ref={noteRef}
          className={`absolute top-0 left-0 grid h-16 w-28 touch-none place-content-center rounded-sm bg-primary font-medium text-primary-foreground shadow-sm select-none ${running ? '' : 'cursor-grab active:cursor-grabbing'}`}
          style={{ transform: `translate(${note.x}px, ${note.y}px)` }}
          onPointerDown={(event) => !running && event.currentTarget.setPointerCapture(event.pointerId)}
          onPointerMove={(event) => {
            if (running || !event.currentTarget.hasPointerCapture(event.pointerId)) return
            moveTo(variant, note.x + event.movementX, note.y + event.movementY, showSaved)
          }}
        >
          {note.text}
        </div>
      </div>
    </div>
  )
}

export const autosaveSlide: SlideDef = {
  id: 'autosave',
  chapter: 'Main thread',
  title: 'Autosave makes the whiteboard stutter',
  problem: 'A whiteboard keeps its state in a store that saves itself to localStorage on each change. While someone drags a note, that is once per frame. Each time, the app turns the whole drawing into a string and writes it, and localStorage makes the main thread wait for both.',
  fix: 'Save when the user pauses, and save only what changed. IndexedDB holds each shape as its own record and writes in the background. A long drag ends in one small write.',
  caveat: 'If the tab crashes, the last moments since the previous save are lost. Save at once when the page is hidden, using the visibilitychange event, and tell people when their work is stored. IndexedDB is clumsy to use directly, so a small wrapper such as idb helps. For a few settings, localStorage is fine, but it is full at about 5 MB.',
  agent: {
    title: 'Save small changes, later',
    prompt: 'Look for `localStorage.setItem` and `JSON.stringify` in handlers for typing, dragging or scrolling, and in store plugins that persist state on each change. Both block the main thread and grow with the size of the state. Save after a pause of about 300 ms and at once on `visibilitychange`, when the page becomes hidden. If the state can exceed about 100 KB, move it to IndexedDB, with one record per item, and write only the changed ones. Migrate what users have already stored, handle a full disk, and show when the last save succeeded.',
  },
  variants: {
    before: {
      label: 'save everything on each change',
      file: 'store.ts',
      code: `
store.subscribe((state) => {
  localStorage.setItem('whiteboard', JSON.stringify(state.shapes))
})`,
    },
    after: {
      label: 'save the changed shape after a pause',
      file: 'store.ts',
      code: `
const changed = new Map()
let timer

store.onShapeChange((shape) => {
  changed.set(shape.id, shape)
  clearTimeout(timer)
  timer = setTimeout(save, 300)
})

function save() {
  const transaction = db.transaction('shapes', 'readwrite')
  for (const shape of changed.values()) {
    transaction.objectStore('shapes').put(shape)
  }
  changed.clear()
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) save()
})`,
    },
  },
  params: [{
    id: 'kilobytes', label: 'Size of the drawing', initial: 4000,
    options: [500, 2000, 4000].map((value) => ({ value, label: `${formatNumber(value / 1000)} MB drawing` })),
  }],
  metrics: [
    { key: 'work', label: 'Work per move', unit: 'ms', better: 'lower' },
    { key: 'slowest', label: 'Slowest move', unit: 'ms', better: 'lower' },
    { key: 'written', label: 'Data written', unit: 'KB', better: 'lower' },
    { key: 'savedAfter', label: 'Last move to saved', unit: 'ms', better: 'lower' },
  ],
  Stage,
}
