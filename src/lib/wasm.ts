import { instantiateKernels } from '@/wasm/kernels'
import url from '@/wasm/kernels.wasm?url'

/** Each caller gets its own instance, and with it its own memory. */
export const loadKernels = () => instantiateKernels(fetch(url))
