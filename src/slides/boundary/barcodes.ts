import { createRandom } from '@/lib/random'
import { type Kernels, allocate } from '@/wasm/kernels'

const CODE_LENGTH = 13
/** Bytes per line, including the line break. */
export const STRIDE = CODE_LENGTH + 1

export function isValidEan(code: string): boolean {
  if (code.length !== CODE_LENGTH) return false
  let sum = 0
  for (let i = 0; i < CODE_LENGTH; i++) {
    const digit = code.charCodeAt(i) - 48
    if (digit < 0 || digit > 9) return false
    sum += i & 1 ? digit * 3 : digit
  }
  return sum % 10 === 0
}

/** A text file with one EAN-13 per line, about 2% of them with a wrong check digit. */
export function createBarcodeFile(count: number): Uint8Array<ArrayBuffer> {
  const random = createRandom(count)
  const bytes = new Uint8Array(count * STRIDE)
  for (let i = 0; i < count; i++) {
    const at = i * STRIDE
    let sum = 0
    for (let k = 0; k < CODE_LENGTH - 1; k++) {
      const digit = Math.floor(random() * 10)
      bytes[at + k] = 48 + digit
      sum += k & 1 ? digit * 3 : digit
    }
    const check = (10 - (sum % 10)) % 10
    bytes[at + CODE_LENGTH - 1] = 48 + (random() < 0.02 ? (check + 1) % 10 : check)
    bytes[at + CODE_LENGTH] = 10
  }
  return bytes
}

const readLines = (file: Uint8Array) => new TextDecoder().decode(file).trimEnd().split('\n')

/** Each returns the number of invalid barcodes. */
export class BarcodeChecker {
  private slot: number
  private codes: number
  private results: number
  private encoder = new TextEncoder()

  constructor(private kernels: Kernels, private count: number) {
    ;[this.slot, this.codes, this.results] = allocate(kernels, [32, count * STRIDE, count])
  }

  inJavaScript(file: Uint8Array): number {
    let invalid = 0
    for (const code of readLines(file)) if (!isValidEan(code)) invalid++
    return invalid
  }

  oneByOne(file: Uint8Array): number {
    const { kernels, slot, encoder } = this
    const target = new Uint8Array(kernels.memory.buffer, slot, 32)
    let invalid = 0
    for (const code of readLines(file)) {
      encoder.encodeInto(code, target)
      if (!kernels.isValidEan(slot)) invalid++
    }
    return invalid
  }

  allAtOnce(file: Uint8Array): number {
    const { kernels, codes, results, count } = this
    new Uint8Array(kernels.memory.buffer, codes, file.length).set(file)
    return kernels.checkEans(codes, STRIDE, results, count)
  }
}
