import { createRandom } from '@/lib/random'

const BRANDS = ['Aarvo', 'Belmo', 'Corvid', 'Dunlin', 'Elmar', 'Fjord', 'Gantry', 'Halden']
const QUALITIES = ['wireless', 'compact', 'foldable', 'waterproof', 'portable', 'ergonomic', 'rechargeable', 'magnetic', 'insulated', 'adjustable']
const COLOURS = ['black', 'white', 'silver', 'green', 'navy', 'coral', 'sand', 'graphite']
const NOUNS = ['headphones', 'keyboard', 'speaker', 'backpack', 'lantern', 'bottle', 'charger', 'monitor', 'microphone', 'toothbrush', 'thermostat', 'tripod', 'umbrella', 'notebook', 'suitcase', 'projector']

export function createCatalogue(size: number): string[] {
  const random = createRandom(size)
  const pick = (list: string[]) => list[Math.floor(random() * list.length)]
  return Array.from({ length: size }, () => {
    const model = 100 + Math.floor(random() * 900)
    return `${pick(BRANDS)} ${pick(QUALITIES)} ${pick(NOUNS)} ${pick(COLOURS)} ${model}`
  })
}

const previous = new Uint8Array(64)
const current = new Uint8Array(64)

/** Edits needed to turn `query` into some prefix of `word`. */
export function prefixDistance(query: string, word: string): number {
  const width = Math.min(word.length, query.length + 2)
  let above = previous
  let row = current
  for (let j = 0; j <= width; j++) above[j] = j
  for (let i = 1; i <= query.length; i++) {
    row[0] = i
    const code = query.charCodeAt(i - 1)
    for (let j = 1; j <= width; j++) {
      const swap = above[j - 1] + (code === word.charCodeAt(j - 1) ? 0 : 1)
      row[j] = Math.min(swap, above[j] + 1, row[j - 1] + 1)
    }
    ;[above, row] = [row, above]
  }
  let best = Infinity
  for (let j = 0; j <= width; j++) best = Math.min(best, above[j])
  return best
}

/** Typo-tolerant search: every query word has to resemble the start of some product word. */
export function search(catalogue: string[], query: string, limit = 6): string[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean).map((term) => term.slice(0, 60))
  if (terms.length === 0) return []
  const hits: { name: string; cost: number }[] = []
  for (const name of catalogue) {
    const words = name.toLowerCase().split(' ')
    let cost = 0
    for (const term of terms) {
      let best = Infinity
      for (const word of words) best = Math.min(best, prefixDistance(term, word))
      if (best > Math.floor(term.length / 3)) {
        cost = Infinity
        break
      }
      cost += best
    }
    if (cost < Infinity) hits.push({ name, cost })
  }
  return hits.sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name, 'en')).slice(0, limit).map((hit) => hit.name)
}
