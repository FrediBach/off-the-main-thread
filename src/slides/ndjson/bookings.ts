import { createRandom } from '@/lib/random'

export interface Booking {
  id: number
  guest: string
  hotel: string
  arrival: string
  nights: number
  price: number
}

const GUESTS = ['Zoë Müller', 'Luca Rossi', 'Anaïs Favre', 'Noah Weber', 'Mia Brunner', 'Jonas Kägi']
const HOTELS = ['Seeblick, Lucerne', 'Alpina, Davos', 'Beau Rivage, Geneva', 'Krone, Zürich', 'Splendide, Lugano']

export function createBookings(count: number): Booking[] {
  const random = createRandom(count)
  const pick = (list: string[]) => list[Math.floor(random() * list.length)]
  return Array.from({ length: count }, (_, i) => ({
    id: 100001 + i,
    guest: pick(GUESTS),
    hotel: pick(HOTELS),
    arrival: `2026-${String(1 + Math.floor(random() * 12)).padStart(2, '0')}-${String(1 + Math.floor(random() * 28)).padStart(2, '0')}`,
    nights: 1 + Math.floor(random() * 9),
    price: 90 + Math.floor(random() * 400),
  }))
}

export type Format = 'json' | 'ndjson'

/** What a server would send: one JSON array, or one JSON object per line. */
export function encodeBookings(bookings: Booking[], format: Format): Uint8Array<ArrayBuffer> {
  const text = format === 'json' ? JSON.stringify(bookings) : bookings.map((booking) => JSON.stringify(booking) + '\n').join('')
  return new TextEncoder().encode(text)
}
