import { useCallback, useEffect, useRef, useState } from 'react'
import { nextPaint } from '@/lib/bench/frames'
import { addRun } from '@/lib/bench/results'
import { runScenario } from '@/lib/bench/run'
import type { Params, Scenario, SlideDef, VariantId } from '@/lib/bench/types'

export function useBench(slide: SlideDef) {
  const [variant, setVariant] = useState<VariantId>('before')
  const [params, setParams] = useState<Params>(() =>
    Object.fromEntries((slide.params ?? []).map((param) => [param.id, param.initial])),
  )
  const [running, setRunning] = useState<VariantId | null>(null)
  const [error, setError] = useState<string | null>(null)
  const scenario = useRef<Scenario | null>(null)
  const controller = useRef<AbortController | null>(null)

  useEffect(() => () => controller.current?.abort(), [])

  const register = useCallback((next: Scenario | null) => {
    scenario.current = next
  }, [])

  const run = async (variants: VariantId[]) => {
    if (controller.current) return
    const abort = (controller.current = new AbortController())
    setError(null)
    try {
      for (const next of variants) {
        setVariant(next)
        setRunning(next)
        // Let the stage mount for this variant and register its scenario.
        await nextPaint()
        await nextPaint()
        abort.signal.throwIfAborted()
        if (!scenario.current) throw new Error('This demo is not ready yet.')
        addRun(slide.id, params, await runScenario(scenario.current, next, params, abort.signal))
      }
    } catch (reason) {
      if (!abort.signal.aborted) setError(reason instanceof Error ? reason.message : String(reason))
    } finally {
      controller.current = null
      if (!abort.signal.aborted) setRunning(null)
    }
  }

  return { variant, setVariant, params, setParams, running, error, run, register }
}
