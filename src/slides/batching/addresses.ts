import { createRandom } from '@/lib/random'

export interface Address {
  name: string
  email: string
  zip: string
  iban: string
}

export const VALID = 0
export const BAD_EMAIL = 1
export const BAD_ZIP = 2
export const BAD_IBAN = 4

/** ISO 7064 mod 97, digit by digit so the number never overflows. */
export function ibanRemainder(iban: string): number {
  const rearranged = iban.slice(4) + iban.slice(0, 4)
  let remainder = 0
  for (let i = 0; i < rearranged.length; i++) {
    const code = rearranged.charCodeAt(i)
    remainder = code >= 65 ? (remainder * 100 + code - 55) % 97 : (remainder * 10 + code - 48) % 97
  }
  return remainder
}

/** Returns a bitmask of problems, 0 when the row is fine. */
export function validateAddress(row: Address): number {
  let errors = VALID
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(row.email)) errors |= BAD_EMAIL
  if (!/^[1-9]\d{3}$/.test(row.zip)) errors |= BAD_ZIP
  const iban = row.iban.replaceAll(' ', '')
  if (!/^CH\d{19}$/.test(iban) || ibanRemainder(iban) !== 1) errors |= BAD_IBAN
  return errors
}

export function createAddresses(count: number): Address[] {
  const random = createRandom(count)
  return Array.from({ length: count }, (_, i) => {
    const account = Array.from({ length: 17 }, () => Math.floor(random() * 10)).join('')
    const check = String(98 - ibanRemainder(`CH00${account}`)).padStart(2, '0')
    return {
      name: `Customer ${i + 1}`,
      email: random() < 0.04 ? `customer${i}.example.com` : `customer${i}@example.com`,
      zip: random() < 0.03 ? String(Math.floor(random() * 999)) : String(1000 + Math.floor(random() * 8999)),
      iban: random() < 0.03 ? `CH00${account}` : `CH${check}${account}`,
    }
  })
}
