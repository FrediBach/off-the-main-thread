export const PREVIEW_WIDTH = 240
export const PREVIEW_HEIGHT = 180

/** Width and height of a 4:3 photo. */
export function photoSize(megapixels: number): { width: number; height: number } {
  const height = Math.round(Math.sqrt((megapixels * 1e6 * 3) / 4))
  return { width: Math.round((height * 4) / 3), height }
}
