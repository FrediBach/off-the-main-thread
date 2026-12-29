import type { MetricDef } from './bench/types'

export const formatNumber = (n: number) => {
  const abs = Math.abs(n)
  if (abs >= 1e7) return n.toLocaleString('en', { notation: 'compact', maximumFractionDigits: 1 })
  const digits = abs !== 0 && abs < 10 ? (abs < 1 ? 2 : 1) : 0
  return n.toLocaleString('en', { maximumFractionDigits: digits })
}

export const formatMetric = (n: number, unit: MetricDef['unit']) =>
  unit ? `${formatNumber(n)} ${unit}` : formatNumber(n)

/** "12× lower", or null when there is no meaningful ratio. */
export function describeChange(before: number, after: number): string | null {
  if (before === after) return 'No change'
  if (after === 0 && before > 0) return 'Down to zero'
  if (before <= 0 || after < 0) return null
  const ratio = before > after ? before / after : after / before
  if (ratio < 1.1) {
    const percent = Math.abs(after - before) / before * 100
    return `${percent < 0.01 ? '<0.01' : formatNumber(percent)}% ${after < before ? 'lower' : 'higher'}`
  }
  const rounded = ratio >= 10 ? Math.round(ratio).toLocaleString('en') : ratio.toFixed(1)
  return `${rounded}× ${after < before ? 'lower' : 'higher'}`
}
