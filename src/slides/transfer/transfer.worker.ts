import { Transfer, expose } from '@/lib/worker-server'
import { meterExposure } from './exposure'

interface Job {
  pixels: Uint8ClampedArray<ArrayBuffer>
  transfer: boolean
}

const api = {
  meter({ pixels, transfer }: Job) {
    const value = { pixels, exposure: meterExposure(pixels) }
    return new Transfer(value, transfer ? [pixels.buffer] : [])
  },
}

export type TransferApi = typeof api
expose(api)
