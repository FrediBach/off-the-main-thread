import { expose } from '@/lib/worker-server'
import { generateCsv, importOrders } from './orders'

const api = {
  generate: (rows: number) => new Blob([generateCsv(rows)], { type: 'text/csv' }),
  import: async (file: Blob) => importOrders(await file.text()),
}

export type CsvApi = typeof api
expose(api)
