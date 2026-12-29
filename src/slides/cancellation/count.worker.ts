import { expose } from '@/lib/worker-server'
import { createCatalogue, search } from '../search/catalogue'

let catalogue: string[] = []
const api = {
  load(size: number) {
    if (catalogue.length !== size) catalogue = createCatalogue(size)
  },
  count({ query, from, size }: { query: string; from: number; size: number }) {
    return search(catalogue.slice(from, from + size), query, size).length
  },
}
export type CountApi = typeof api
expose(api)
