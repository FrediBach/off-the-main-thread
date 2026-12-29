import { createContext, useContext, useEffect, useRef } from 'react'
import type { Scenario } from './types'

export const ScenarioRegistry = createContext<(scenario: Scenario | null) => void>(() => {})

/** Called by a stage to tell the harness what to measure. */
export function useScenario(scenario: Scenario) {
  const register = useContext(ScenarioRegistry)
  const latest = useRef(scenario)
  useEffect(() => {
    latest.current = scenario
  })
  useEffect(() => {
    register((ctx) => latest.current(ctx))
    return () => register(null)
  }, [register])
}
