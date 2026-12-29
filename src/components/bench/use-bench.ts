import { useCallback, useEffect, useRef, useState } from 'react'
import { nextPaint } from '@/lib/bench/frames'
import { addRun } from '@/lib/bench/results'
import { runScenario } from '@/lib/bench/run'
import { type Params, type Scenario, type SlideDef, VARIANT_NAME, type VariantId } from '@/lib/bench/types'

export function useBench(slide: SlideDef, initial: VariantId = 'before') {
  const [variant, setVariant] = useState<VariantId>(initial)
  const [params, setParams] = useState<Params>(() =>
    Object.fromEntries((slide.params ?? []).map((param) => [param.id, param.initial])),
  )
  const [running, setRunning] = useState<VariantId | null>(null)
  const [announcement, setAnnouncement] = useState('')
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
    setAnnouncement('')
    try {
      for (const [i, next] of variants.entries()) {
        setVariant(next)
        setRunning(next)
        // Let the stage mount for this variant and register its scenario.
        await nextPaint()
        await nextPaint()
        abort.signal.throwIfAborted()
        if (!scenario.current) throw new Error('This demo is not ready yet.')
        addRun(slide.id, params, await runScenario(scenario.current, next, params, abort.signal))
        setAnnouncement(`${VARIANT_NAME[next]} run ${i + 1} of ${variants.length} complete.`)
      }
    } catch (reason) {
      if (!abort.signal.aborted) setError(reason instanceof Error ? reason.message : String(reason))
    } finally {
      controller.current = null
      if (!abort.signal.aborted) setRunning(null)
    }
  }

  return { variant, setVariant, params, setParams, running, announcement, error, clearError: () => setError(null), run, register }
}
