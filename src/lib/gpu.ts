let devicePromise: Promise<GPUDevice | null> | undefined

/** One shared device. Resolves to null when WebGPU is not available. */
export function getGpuDevice(): Promise<GPUDevice | null> {
  devicePromise ??= (async () => {
    const adapter = await navigator.gpu?.requestAdapter().catch(() => null)
    if (!adapter) return null
    const device = await adapter.requestDevice()
    void device.lost.then(() => {
      devicePromise = undefined
    })
    return device
  })().catch(() => null)
  return devicePromise
}

/** Parses a hex theme colour into normalised RGBA. Minified CSS may use the #rgb form. */
export function rgba(hex: string, alpha = 1): [number, number, number, number] {
  const digits = hex.slice(1)
  const n = parseInt(digits.length === 3 ? digits.replace(/./g, '$&$&') : digits, 16)
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, alpha]
}
