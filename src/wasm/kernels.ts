export interface Kernels {
  memory: WebAssembly.Memory
  heapBase(): number
  blur(src: number, dst: number, row: number, tmp: number, weights: number, w: number, h: number, radius: number): void
  dotAll(query: number, matrix: number, scores: number, count: number, dims: number): void
  isValidEan(code: number): number
  checkEans(codes: number, stride: number, out: number, count: number): number
}

const PAGE = 65536

/** Hands out consecutive 16-byte aligned blocks of WASM memory, growing it as needed. */
export function allocate(kernels: Kernels, sizes: number[]): number[] {
  let offset = kernels.heapBase()
  const pointers = sizes.map((size) => {
    const pointer = offset
    offset = (offset + size + 15) & ~15
    return pointer
  })
  const missing = offset - kernels.memory.buffer.byteLength
  if (missing > 0) kernels.memory.grow(Math.ceil(missing / PAGE))
  return pointers
}

export async function instantiateKernels(source: BufferSource | Promise<globalThis.Response>): Promise<Kernels> {
  const imports = { env: { abort: () => { throw new Error('WASM aborted') } } }
  const { instance } =
    source instanceof Promise
      ? await WebAssembly.instantiateStreaming(source, imports)
      : await WebAssembly.instantiate(source, imports)
  return instance.exports as unknown as Kernels
}
