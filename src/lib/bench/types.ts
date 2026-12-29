import type { ComponentType, ReactNode } from 'react'

export type VariantId = 'before' | 'after'
export const VARIANT_NAME: Record<VariantId, string> = { before: 'Unoptimised', after: 'Optimised' }
export type Params = Record<string, number>

/** A stretch of work on one thread. Times are milliseconds since the run began. */
export interface Span {
  lane: string
  start: number
  end: number
  label?: string
  /** A timestamp without a duration. */
  point?: boolean
}

/** The gap between two animation frames on the main thread. */
export interface Frame {
  start: number
  duration: number
}

export interface RunResult {
  variant: VariantId
  metrics: Record<string, number>
  frames: Frame[]
  spans: Span[]
  duration: number
}

export interface MetricDef {
  /** `total`, `longestFrame` and `blocked` are measured by the harness; the rest come from the scenario. */
  key: string
  label: string
  unit: 'ms' | 'fps' | 'MB' | 'KB' | 'px' | ''
  better: 'lower' | 'higher'
}

export interface ScenarioContext {
  variant: VariantId
  params: Params
  signal: AbortSignal
  /** Finish untimed setup, let the page settle, then start the clock. */
  begin(): Promise<void>
  /** Stop the clock and await the last frame before untimed teardown. */
  end(): Promise<void>
  /** A point in time with no measured duration. */
  mark(lane: string, time: number, label: string): void
  /** Record work on a lane. Arguments are `performance.now()` values. */
  span(lane: string, start: number, end: number, label?: string): void
}

export type Scenario = (ctx: ScenarioContext) => Promise<Record<string, number> | void>

export interface StageProps {
  variant: VariantId
  params: Params
  running: boolean
  clearError(): void
}

export interface ParamDef {
  id: string
  label: string
  options: { value: number; label: string }[]
  initial: number
}

export type Capability = 'shared-memory' | 'webgpu' | 'scroll-timeline'
export type Chapter = 'Main thread' | 'Modern CSS' | 'Web Workers' | 'Ahead of time' | 'Loading' | 'Memory' | 'WebAssembly' | 'WebGPU'

export interface VariantInfo {
  /** What this version does, in a few words. */
  label: string
  /** Shown above the code sample. */
  file: string
  code: string
}

/** Guidance for a coding agent. Every slide's prompt is also one rule in the performance skill. */
export interface AgentGuidance {
  /** Heading in the skill. */
  title: string
  /** Makes sense on its own. Plain text, with backticks around code. */
  prompt: string
}

export type SlideMeta = Pick<SlideDef, 'id' | 'chapter' | 'title' | 'params' | 'metrics' | 'agent' | 'requires'>

export interface SlideDef {
  id: string
  chapter: Chapter
  title: string
  question: string
  problem: ReactNode
  fix: ReactNode
  /** When this technique does not pay off. */
  measurement?: ReactNode
  caveat: ReactNode
  library?: { name: string; url: string; description: string }
  agent: AgentGuidance
  variants: Record<VariantId, VariantInfo>
  params?: ParamDef[]
  metrics: MetricDef[]
  /** Needed by the optimised variant. */
  requires?: Capability
  Stage: ComponentType<StageProps>
}
