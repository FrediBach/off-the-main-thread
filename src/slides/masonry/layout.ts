import { createRandom } from '@/lib/random'

const GAP = 8
const SENTENCES = [
  'Arrived on time.',
  'The shelf fits the wall perfectly.',
  'One screw was missing, but support sent it the next day.',
  'Easy to put together.',
  'The colour is a little darker than in the photo.',
  'We would order here again.',
  'My daughter loves it, and so does the cat.',
  'Solid wood, no smell.',
  'The courier carried it up to the third floor without complaining.',
]

export function createCards(container: HTMLElement, count: number): HTMLElement[] {
  const random = createRandom(count)
  container.replaceChildren(
    ...Array.from({ length: count }, (_, i) => {
      const card = document.createElement('div')
      const first = Math.floor(random() * SENTENCES.length)
      const length = 1 + Math.floor(random() ** 2 * 4)
      const review = Array.from({ length }, (_, k) => SENTENCES[(first + k * 2) % SENTENCES.length])
      card.textContent = `${i + 1}. ${review.join(' ')}`
      return card
    }),
  )
  return [...container.children] as HTMLElement[]
}

/** Puts each card into the shortest column. */
class Columns {
  readonly cardWidth: number
  private heights: number[]
  constructor(readonly columns: number, width: number) {
    this.heights = Array<number>(columns).fill(0)
    this.cardWidth = Math.floor((width - (columns - 1) * GAP) / columns)
  }
  place(card: HTMLElement, height: number) {
    const column = this.heights.indexOf(Math.min(...this.heights))
    card.style.left = `${column * (this.cardWidth + GAP)}px`
    card.style.top = `${this.heights[column]}px`
    this.heights[column] += height + GAP
  }
}

/** Reads a height right after writing styles, so every card forces a new layout. */
export function layOutInterleaved(cards: HTMLElement[], columns: number, width: number) {
  const grid = new Columns(columns, width)
  for (const card of cards) {
    card.style.width = `${grid.cardWidth}px`
    grid.place(card, card.offsetHeight)
  }
}

/** Same result, with all writes and all reads kept apart: one forced layout in total. */
export function layOutBatched(cards: HTMLElement[], columns: number, width: number) {
  const grid = new Columns(columns, width)
  for (const card of cards) card.style.width = `${grid.cardWidth}px`
  const heights = cards.map((card) => card.offsetHeight)
  cards.forEach((card, i) => grid.place(card, heights[i]))
}
