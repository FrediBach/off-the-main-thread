import type { SlideDef } from '@/lib/bench/types'
import { describeChange, formatMetric } from '@/lib/format'
import { slides } from '@/slides'
import { measured } from './measured'

/** The improvement in a slide's first metric, for the navigation. */
export interface Gain {
  metric: string
  /** How many times better the optimised version is. Null if the page cannot measure it. */
  ratio: number | null
  /** "12× lower" */
  summary: string
  /** "120 ms → 10 ms" */
  detail: string
}

export function gainOf({ metrics: [metric] }: SlideDef, { before, after }: { before: number; after: number | null }): Gain {
  const from = formatMetric(before, metric.unit)
  if (after === null) {
    return { metric: metric.label, ratio: null, summary: 'not measurable', detail: `${from} before. CSS runs the fix off the main thread, where scripts cannot see it.` }
  }
  return {
    metric: metric.label,
    ratio: metric.better === 'lower' ? before / after : after / before,
    summary: describeChange(before, after) ?? '',
    detail: `${from} → ${formatMetric(after, metric.unit)}`,
  }
}

export const gains: Record<string, Gain | undefined> = Object.fromEntries(
  slides.map((slide) => [slide.id, gainOf(slide, measured[slide.id])]),
)

/** Segments of a level meter in the navigation. */
export const SEGMENTS = 6
/** From here on, all segments are lit. */
const FULL = 1000

/**
 * Logarithmic, because gains range from a few times to several hundred: each segment stands for about three times more.
 * Every measured gain lights at least one, so that a small gain differs from none.
 */
export const litSegments = (ratio: number) =>
  Math.min(SEGMENTS, Math.max(1, Math.round((Math.log10(ratio) / Math.log10(FULL)) * SEGMENTS)))
