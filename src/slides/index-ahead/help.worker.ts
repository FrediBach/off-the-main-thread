import { expose } from '@/lib/worker-server'
import { type Article, type SearchIndex, buildIndex, createArticles, searchIndex } from './articles'

let articles: Article[] = []
let index: SearchIndex | null = null

const getIndex = () => (index ??= buildIndex(articles))

const api = {
  /** Loads the articles and forgets the index, as a new page would. */
  open(count: number) {
    if (articles.length !== count) articles = createArticles(count)
    index = null
  },
  /** Resolves to the time it took. */
  prepare() {
    const start = performance.now()
    getIndex()
    return performance.now() - start
  },
  search: (query: string) => searchIndex(getIndex(), query),
}

export type HelpApi = typeof api
expose(api)
