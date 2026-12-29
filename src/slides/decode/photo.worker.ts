import { paintLandscape } from '@/lib/landscape'
import { createRandom } from '@/lib/random'
import { Transfer, expose } from '@/lib/worker-server'
import { PREVIEW_HEIGHT, PREVIEW_WIDTH } from './sizes'

const NOISE = 256
let noise: OffscreenCanvas | null = null

/** Sensor noise. Without it, the file would be far smaller and faster to decode than a real photo. */
function getNoise(): OffscreenCanvas {
  if (noise) return noise
  noise = new OffscreenCanvas(NOISE, NOISE)
  const random = createRandom(3)
  const image = new ImageData(NOISE, NOISE)
  for (let i = 0; i < image.data.length; i += 4) {
    image.data.fill(random() * 255, i, i + 3)
    image.data[i + 3] = 22
  }
  noise.getContext('2d')!.putImageData(image, 0, 0)
  return noise
}

/**
 * Firefox decodes for createImageBitmap() on the main thread, even when a worker calls it.
 * ImageDecoder stays in the worker, but not every browser has it.
 */
async function decodeSmall(file: Blob, width: number, height: number): Promise<ImageBitmap> {
  if (!('ImageDecoder' in self) || !(await ImageDecoder.isTypeSupported(file.type))) {
    return createImageBitmap(file, { resizeWidth: width, resizeHeight: height, resizeQuality: 'medium' })
  }
  const decoder = new ImageDecoder({ data: file.stream(), type: file.type })
  try {
    const { image } = await decoder.decode()
    const canvas = new OffscreenCanvas(width, height)
    canvas.getContext('2d')!.drawImage(image, 0, 0, width, height)
    image.close()
    return canvas.transferToImageBitmap()
  } finally {
    decoder.close()
  }
}

const api = {
  /** Makes a JPEG file like one from a camera. Not timed. */
  async shoot({ width, height, seed }: { width: number; height: number; seed: number }) {
    const small = new OffscreenCanvas(640, 480)
    small.getContext('2d')!.putImageData(new ImageData(paintLandscape(640, 480, seed), 640, 480), 0, 0)
    const canvas = new OffscreenCanvas(width, height)
    const context = canvas.getContext('2d')!
    context.drawImage(small, 0, 0, width, height)
    context.fillStyle = context.createPattern(getNoise(), 'repeat')!
    context.fillRect(0, 0, width, height)
    return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 })
  },

  async preview(file: Blob) {
    const bitmap = await decodeSmall(file, PREVIEW_WIDTH, PREVIEW_HEIGHT)
    return new Transfer(bitmap, [bitmap])
  },

  async decode({ file, width, height }: { file: Blob; width: number; height: number }) {
    const bitmap = await decodeSmall(file, width, height)
    return new Transfer(bitmap, [bitmap])
  },
}

export type PhotoApi = typeof api
expose(api)
