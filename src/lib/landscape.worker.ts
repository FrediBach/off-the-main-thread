import { Transfer, expose } from './worker-server'
import { paintLandscape } from './landscape'

const api = {
  paint({ width, height, seed }: { width: number; height: number; seed: number }) {
    const pixels = paintLandscape(width, height, seed)
    return new Transfer(pixels, [pixels.buffer])
  },
}

export type LandscapeApi = typeof api
expose(api)
