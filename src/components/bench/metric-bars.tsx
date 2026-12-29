import { isMeasurable, medianMetric } from '@/lib/bench/results'
import type { MetricDef, RunResult, VariantId } from '@/lib/bench/types'
import { describeChange, formatMetric } from '@/lib/format'

const VARIANTS: VariantId[] = ['before', 'after']

interface Props {
  metric: MetricDef
  runs: Record<VariantId, RunResult[]>
  labels: Record<VariantId, string>
}

/** One metric on its own scale: a bar per variant at the median, with a tick for every run. */
export function MetricBars({ metric, runs, labels }: Props) {
  const values = {
    before: medianMetric(runs.before, metric.key),
    after: medianMetric(runs.after, metric.key),
  }
  const all = VARIANTS.flatMap((v) => runs[v].map((r) => r.metrics[metric.key] ?? 0))
  const max = Math.max(...all, 1e-9)
  const measured = {
    before: runs.before.length > 0 && isMeasurable(runs.before, metric.key),
    after: runs.after.length > 0 && isMeasurable(runs.after, metric.key),
  }
  const both = measured.before && measured.after

  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <h3 className="truncate font-medium">{metric.label}</h3>
        {metric.better === 'higher' && <span className="shrink-0 text-xs text-muted-foreground">higher is better</span>}
      </div>
      <div className="mt-1 h-8 text-[1.75rem] leading-none tracking-[-0.045em] whitespace-nowrap">
        {both && (describeChange(values.before, values.after) ?? '')}
      </div>
      <div className="mt-1.5 space-y-1.5">
        {VARIANTS.map((variant) => (
          <div key={variant} className="flex items-center gap-2" title={labels[variant]}>
            <div className="relative h-2.5 flex-1">
              {measured[variant] && (
                <div
                  className="h-full min-w-0.5 transition-[width] duration-300"
                  style={{ width: `${(values[variant] / max) * 100}%`, background: `var(--${variant})` }}
                />
              )}
              {measured[variant] && runs[variant].length > 1 &&
                runs[variant].map((run, i) => (
                  <div
                    key={i}
                    className="absolute -top-0.5 h-3.5 w-px bg-foreground/45"
                    style={{ left: `${((run.metrics[metric.key] ?? 0) / max) * 100}%` }}
                  />
                ))}
            </div>
            <span className="min-w-20 shrink-0 text-right text-sm">
              {measured[variant] ? formatMetric(values[variant], metric.unit) : (
                <span className="text-muted-foreground">{runs[variant].length > 0 ? 'not measurable' : 'not run'}</span>
              )}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
