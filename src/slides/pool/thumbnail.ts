import { paintLandscape } from '@/lib/landscape'

export const THUMB_WIDTH = 160
export const THUMB_HEIGHT = 120
const SCALE = 8

/** "Decodes" a photo and shrinks it by averaging each 8 x 8 block. */
export function createThumbnail(seed: number): Uint8ClampedArray<ArrayBuffer> {
  const width = THUMB_WIDTH * SCALE
  const photo = paintLandscape(width, THUMB_HEIGHT * SCALE, seed)
  const thumbnail = new Uint8ClampedArray(THUMB_WIDTH * THUMB_HEIGHT * 4)
  for (let y = 0; y < THUMB_HEIGHT; y++) {
    for (let x = 0; x < THUMB_WIDTH; x++) {
      for (let c = 0; c < 4; c++) {
        let sum = 0
        for (let dy = 0; dy < SCALE; dy++) {
          let i = ((y * SCALE + dy) * width + x * SCALE) * 4 + c
          for (let dx = 0; dx < SCALE; dx++, i += 4) sum += photo[i]
        }
        thumbnail[(y * THUMB_WIDTH + x) * 4 + c] = sum / (SCALE * SCALE)
      }
    }
  }
  return thumbnail
}
