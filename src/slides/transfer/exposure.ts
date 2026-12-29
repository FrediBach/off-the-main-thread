/** A deliberately light operation, so the cost of moving the pixels dominates. */
export function meterExposure(pixels: Uint8ClampedArray): number {
  let sum = 0
  let samples = 0
  for (let i = 0; i < pixels.length; i += 4096) {
    sum += 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]
    samples++
  }
  return sum / samples
}
