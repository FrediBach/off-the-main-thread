import { createRandom } from '@/lib/random'

export interface Stroke {
  id: string
  kind: 'stroke'
  width: number
  /** x, y and pressure of each point. */
  points: number[]
}

export interface Note {
  id: string
  kind: 'note'
  text: string
  x: number
  y: number
}

export type Shape = Stroke | Note

export const BOARD_WIDTH = 1200
export const BOARD_HEIGHT = 300
const POINTS_PER_STROKE = 80
const round = (value: number) => Math.round(value * 100) / 100

/** A whiteboard whose JSON is about `kilobytes` long. The first shape is the note that people drag. */
export function createDrawing(kilobytes: number): Shape[] {
  const random = createRandom(5)
  const note: Note = { id: 'note', kind: 'note', text: 'Drag me', x: 40, y: 40 }
  const shapes: Shape[] = [note]
  let size = 0
  while (size < kilobytes * 1000) {
    const points: number[] = []
    let x = random() * BOARD_WIDTH
    let y = random() * BOARD_HEIGHT
    let angle = random() * Math.PI * 2
    for (let i = 0; i < POINTS_PER_STROKE; i++) {
      angle += (random() - 0.5) * 0.7
      x += Math.cos(angle) * 2
      y += Math.sin(angle) * 2
      points.push(round(x), round(y), round(0.3 + random() * 0.6))
    }
    const stroke: Stroke = { id: `stroke-${shapes.length}`, kind: 'stroke', width: 1 + Math.floor(random() * 3), points }
    size += JSON.stringify(stroke).length + 1
    shapes.push(stroke)
  }
  return shapes
}
