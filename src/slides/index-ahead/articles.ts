import { createRandom } from '@/lib/random'

const TASKS = ['Change', 'Cancel', 'Track', 'Return', 'Export', 'Share', 'Renew', 'Dispute', 'Verify', 'Download']
const THINGS = ['invoice', 'refund', 'delivery', 'subscription', 'password', 'address', 'voucher', 'warranty', 'payment', 'account', 'receipt', 'order']
const PLACES = ['in the app', 'on the website', 'by phone', 'in a shop', 'from abroad', 'as a guest', 'for a company', 'after a move']
const FILLER = 'please check your details before you continue because changes can take a few working days to appear and our team will write to you when everything is complete if something looks wrong open the form again select the right option then confirm with the code we sent'.split(' ')
const WORDS_PER_ARTICLE = 90

export interface Article {
  title: string
  body: string
}

export function createArticles(count: number): Article[] {
  const random = createRandom(count)
  const pick = (list: string[]) => list[Math.floor(random() * list.length)]
  return Array.from({ length: count }, () => {
    const thing = pick(THINGS)
    const words = Array.from({ length: WORDS_PER_ARTICLE }, () => {
      const kind = random()
      return kind < 0.05 ? thing : kind < 0.08 ? pick(THINGS) : kind < 0.1 ? `case-${Math.floor(random() * 5000)}` : pick(FILLER)
    })
    return { title: `${pick(TASKS)} your ${thing} ${pick(PLACES)}`, body: `${words.join(' ')}.` }
  })
}

const wordsOf = (text: string) => text.toLowerCase().match(/[a-z0-9-]+/g) ?? []
/** A word in the title counts as much as this many in the text. */
const TITLE_WEIGHT = 10

/** Says for each word which articles contain it, and how prominently. */
export interface SearchIndex {
  articles: Article[]
  /** Sorted, so that words with the same beginning are next to each other. */
  words: string[]
  /** Article id to weight, in the order of `words`. */
  entries: Map<number, number>[]
}

export function buildIndex(articles: Article[]): SearchIndex {
  const byWord = new Map<string, Map<number, number>>()
  articles.forEach(({ title, body }, id) => {
    const add = (word: string, weight: number) => {
      let entry = byWord.get(word)
      if (!entry) byWord.set(word, (entry = new Map()))
      entry.set(id, (entry.get(id) ?? 0) + weight)
    }
    for (const word of wordsOf(title)) add(word, TITLE_WEIGHT)
    for (const word of wordsOf(body)) add(word, 1)
  })
  const words = [...byWord.keys()].sort()
  return { articles, words, entries: words.map((word) => byWord.get(word)!) }
}

export interface SearchResult {
  found: number
  titles: string[]
}

/** Articles that contain, for each word of the query, a word that starts with it. */
export function searchIndex({ articles, words, entries }: SearchIndex, query: string, limit = 5): SearchResult {
  const terms = wordsOf(query)
  if (terms.length === 0) return { found: 0, titles: [] }
  const total = new Uint32Array(articles.length)
  const matched = new Uint8Array(articles.length)
  terms.forEach((term, t) => {
    words.forEach((word, w) => {
      if (!word.startsWith(term)) return
      for (const [id, weight] of entries[w]) {
        // Only articles that matched all terms so far can still count.
        if (matched[id] < t) continue
        matched[id] = t + 1
        total[id] += weight
      }
    })
  })
  const ids: number[] = []
  matched.forEach((count, id) => {
    if (count === terms.length) ids.push(id)
  })
  ids.sort((a, b) => total[b] - total[a] || a - b)
  return { found: ids.length, titles: ids.slice(0, limit).map((id) => articles[id].title) }
}
