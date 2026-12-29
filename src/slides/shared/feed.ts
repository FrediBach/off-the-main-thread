export const COLUMNS = 100
export const ROWS = 34
export const INSTRUMENTS = COLUMNS * ROWS
/** Prices are integers in cents, so Atomics can read and write them. */
export const OPENING_PRICE = 10000
/** Counts published updates. Stored right after the prices. */
export const VERSION_SLOT = 0

export interface Quote {
  id: number
  price: number
  time: number
}

export interface FeedStart {
  instruments: number
  updatesPerSecond: number
  perFrame: boolean
  shared: SharedArrayBuffer | null
}
