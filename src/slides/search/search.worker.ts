import { expose } from '@/lib/worker-server'
import { createCatalogue, search } from './catalogue'

let catalogue: string[] = []

const api = {
  load(size: number) {
    if (catalogue.length !== size) catalogue = createCatalogue(size)
  },
  search: (query: string) => search(catalogue, query),
}

export type SearchApi = typeof api
expose(api)
