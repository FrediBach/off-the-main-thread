import { expose } from '@/lib/worker-server'
import { type Orders, buildReport, createOrders } from './reports'

let orders: Orders | null = null

const api = {
  load(count: number) {
    if (orders?.count !== count) orders = createOrders(count)
  },
  report: (region: number) => buildReport(orders!, region),
}

export type ReportApi = typeof api
expose(api)
