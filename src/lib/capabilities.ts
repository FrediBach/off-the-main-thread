import { useEffect, useState } from 'react'
import type { Capability } from './bench/types'
import { getGpuDevice } from './gpu'

export type CapabilityState = 'checking' | 'available' | 'missing'

export const MISSING_REASON: Record<Capability, string> = {
  'shared-memory':
    'SharedArrayBuffer is not available. The page has to be served with the COOP and COEP headers described in the README.',
  webgpu: 'This browser has no WebGPU adapter. Try a current Chrome, Edge or Safari with hardware acceleration on.',
  'scroll-timeline': 'This browser does not support animation-timeline yet. Try a current Chrome, Edge, Safari or Firefox.',
}

export function useCapability(capability: Capability | undefined): CapabilityState {
  const [webgpu, setWebgpu] = useState<CapabilityState>('checking')
  useEffect(() => {
    if (capability !== 'webgpu') return
    let live = true
    void getGpuDevice().then((device) => live && setWebgpu(device ? 'available' : 'missing'))
    return () => {
      live = false
    }
  }, [capability])
  if (capability === 'webgpu') return webgpu
  if (capability === 'shared-memory') return globalThis.crossOriginIsolated && typeof SharedArrayBuffer !== 'undefined' ? 'available' : 'missing'
  if (capability === 'scroll-timeline') return CSS.supports('animation-timeline: scroll()') ? 'available' : 'missing'
  return 'available'
}
