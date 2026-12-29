import { createRandom } from '@/lib/random'

export interface Customer {
  id: string
  name: string
  city: string
}

export interface Order {
  id: number
  customerId: string
  total: number
}

export interface OrderRow extends Order {
  customer: Customer | undefined
}

const FIRST = ['Anna', 'Marco', 'Elena', 'Jonas', 'Sophie', 'Luca', 'Miriam', 'Peter']
const LAST = ['Meier', 'Rossi', 'Keller', 'Huber', 'Brunner', 'Favre', 'Weber', 'Moser']
const CITIES = ['Zurich', 'Bern', 'Basel', 'Geneva', 'Lugano', 'Lucerne']

export function createShop(size: number): { customers: Customer[]; orders: Order[] } {
  const random = createRandom(size)
  const pick = (list: string[]) => list[Math.floor(random() * list.length)]
  const customers = Array.from({ length: size }, (_, i) => ({
    id: `C-${String(i + 1).padStart(6, '0')}`,
    name: `${pick(FIRST)} ${pick(LAST)}`,
    city: pick(CITIES),
  }))
  const orders = Array.from({ length: size }, (_, i) => ({
    id: i + 1,
    customerId: customers[Math.floor(random() * size)].id,
    total: 20 + Math.floor(random() * 900),
  }))
  return { customers, orders }
}

export const joinWithFind = (orders: Order[], customers: Customer[]): OrderRow[] =>
  orders.map((order) => ({ ...order, customer: customers.find((customer) => customer.id === order.customerId) }))

export function joinWithMap(orders: Order[], customers: Customer[]): OrderRow[] {
  const byId = new Map<string, Customer>()
  for (const customer of customers) {
    if (!byId.has(customer.id)) byId.set(customer.id, customer)
  }
  return orders.map((order) => ({ ...order, customer: byId.get(order.customerId) }))
}
