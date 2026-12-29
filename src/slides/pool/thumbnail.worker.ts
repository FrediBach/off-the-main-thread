import { Transfer, expose } from '@/lib/worker-server'
import { createThumbnail } from './thumbnail'

const api = {
  thumbnail(seed: number) {
    const pixels = createThumbnail(seed)
    return new Transfer(pixels, [pixels.buffer])
  },
}

export type ThumbnailApi = typeof api
expose(api)
