import { useSyncExternalStore } from 'react'
import { median } from './frames'
import type { Params, RunResult, VariantId } from './types'

const KEEP = 9
const EMPTY: RunResult[] = []
const runs = new Map<string, RunResult[]>()
const listeners = new Set<() => void>()

// Runs are only comparable at the same settings, so the settings are part of the key.
const keyOf = (slide: string, params: Params, variant: VariantId) =>
  `${slide}|${JSON.stringify(params)}|${variant}`

const notify = () => listeners.forEach((listener) => listener())

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Historical samples need metrics only. The timeline always shows the last run. */
export function appendRun(previous: RunResult[], result: RunResult): RunResult[] {
  const kept = previous.slice(1 - KEEP)
  const last = kept.at(-1)
  if (last) kept[kept.length - 1] = { ...last, frames: [], spans: [] }
  return [...kept, result]
}

export function addRun(slide: string, params: Params, result: RunResult) {
  const key = keyOf(slide, params, result.variant)
  runs.set(key, appendRun(runs.get(key) ?? EMPTY, result))
  notify()
}

export function clearRuns(slide: string, params: Params) {
  runs.delete(keyOf(slide, params, 'before'))
  runs.delete(keyOf(slide, params, 'after'))
  notify()
}

export function useRuns(slide: string, params: Params): Record<VariantId, RunResult[]> {
  const before = useSyncExternalStore(subscribe, () => runs.get(keyOf(slide, params, 'before')) ?? EMPTY)
  const after = useSyncExternalStore(subscribe, () => runs.get(keyOf(slide, params, 'after')) ?? EMPTY)
  return { before, after }
}

export const medianMetric = (results: RunResult[], key: string) =>
  median(results.map((r) => r.metrics[key] ?? 0))

/** False if the runs exist but the page has no way to observe this value, for example off the main thread. */
export const isMeasurable = (results: RunResult[], key: string) => results.every((r) => key in r.metrics)
