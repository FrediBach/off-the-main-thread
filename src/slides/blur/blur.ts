import { type Kernels, allocate } from '@/wasm/kernels'

export function gaussianWeights(radius: number): Float32Array<ArrayBuffer> {
  const weights = new Float32Array(2 * radius + 1)
  const sigma = Math.max(radius / 2, 0.5)
  let sum = 0
  for (let i = -radius; i <= radius; i++) sum += weights[i + radius] = Math.exp(-(i * i) / (2 * sigma * sigma))
  return weights.map((weight) => weight / sum)
}

/** Same algorithm and memory layout as `blur` in assembly/index.ts. */
export class JsBlur {
  private tmp: Float32Array
  constructor(readonly source: Uint8ClampedArray, readonly width: number, readonly height: number) {
    this.tmp = new Float32Array(width * height * 4)
  }

  run(radius: number): Uint8ClampedArray<ArrayBuffer> {
    const { source, width: w, height: h, tmp } = this
    const weights = gaussianWeights(radius)
    const taps = weights.length
    const stride = w * 4
    const row = new Float32Array((w + 2 * radius) * 4)
    const output = new Uint8ClampedArray(source.length)

    for (let y = 0; y < h; y++) {
      const line = y * stride
      for (let x = -radius; x < w + radius; x++) {
        const from = line + Math.min(Math.max(x, 0), w - 1) * 4
        const to = (x + radius) * 4
        for (let c = 0; c < 4; c++) row[to + c] = source[from + c]
      }
      for (let x = 0; x < w; x++) {
        let r = 0, g = 0, b = 0, a = 0
        for (let k = 0, i = x * 4; k < taps; k++, i += 4) {
          const weight = weights[k]
          r += row[i] * weight
          g += row[i + 1] * weight
          b += row[i + 2] * weight
          a += row[i + 3] * weight
        }
        const to = line + x * 4
        tmp[to] = r
        tmp[to + 1] = g
        tmp[to + 2] = b
        tmp[to + 3] = a
      }
    }

    for (let y = 0; y < h; y++) {
      row.fill(0, 0, stride)
      for (let k = 0; k < taps; k++) {
        const line = Math.min(Math.max(y + k - radius, 0), h - 1) * stride
        const weight = weights[k]
        for (let i = 0; i < stride; i++) row[i] += tmp[line + i] * weight
      }
      const line = y * stride
      for (let i = 0; i < stride; i++) output[line + i] = row[i] + 0.5 | 0
    }
    return output
  }
}

export const MAX_RADIUS = 32

export class WasmBlur {
  private pointers: number[]
  constructor(private kernels: Kernels, source: Uint8ClampedArray, readonly width: number, readonly height: number) {
    const pixels = width * height
    this.pointers = allocate(kernels, [
      pixels * 4, pixels * 4, (width + 2 * MAX_RADIUS) * 16, pixels * 16, (2 * MAX_RADIUS + 1) * 4,
    ])
    new Uint8ClampedArray(kernels.memory.buffer, this.pointers[0], pixels * 4).set(source)
  }

  run(radius: number): Uint8ClampedArray<ArrayBuffer> {
    const [src, dst, row, tmp, weights] = this.pointers
    const { buffer } = this.kernels.memory
    new Float32Array(buffer, weights, 2 * radius + 1).set(gaussianWeights(radius))
    this.kernels.blur(src, dst, row, tmp, weights, this.width, this.height, radius)
    return new Uint8ClampedArray(buffer as ArrayBuffer, dst, this.width * this.height * 4)
  }
}
