import { isMeasurable, medianMetric } from '@/lib/bench/results'
import type { MetricDef, RunResult, VariantId } from '@/lib/bench/types'
import { describeChange, formatMetric } from '@/lib/format'

const VARIANTS: VariantId[] = ['before', 'after']

interface Props {
  compact?: boolean
  metric: MetricDef
  runs: Record<VariantId, RunResult[]>
  labels: Record<VariantId, string>
}

/** One metric on its own scale: a bar per variant at the median, with a tick for every run. */
export function MetricBars({ metric, runs, labels, compact }: Props) {
  const values = {
    before: medianMetric(runs.before, metric.key),
    after: medianMetric(runs.after, metric.key),
  }
  const samples = (variant: VariantId) => runs[variant].map((r) => r.metrics[metric.key])
  const before = samples('before')
  const after = samples('after')
  const all = [...before, ...after].filter(Number.isFinite)
  const max = Math.max(...all, 1e-9)
  const measured = {
    before: runs.before.length > 0 && isMeasurable(runs.before, metric.key),
    after: runs.after.length > 0 && isMeasurable(runs.after, metric.key),
  }
  const both = measured.before && measured.after
  const overlap = both && (before.length > 1 || after.length > 1)
    && Math.max(...before) >= Math.min(...after) && Math.max(...after) >= Math.min(...before)

  return (
    <div className={compact ? 'min-w-0 lg:grid lg:grid-cols-[minmax(10rem,auto)_1fr] lg:items-center lg:gap-6' : 'min-w-0'}>
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
          <h3 className="font-medium">{metric.label}</h3>
          {metric.better === 'higher' && <span className="text-xs text-muted-foreground">higher is better</span>}
        </div>
        <div className="mt-1 min-h-7 text-2xl leading-none tracking-tight">
          {both && (overlap ? <span className="text-base">Ranges overlap</span> : describeChange(values.before, values.after))}
        </div>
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
            <span className="min-w-16 shrink-0 text-right text-sm">
              <span className="sr-only">{labels[variant]} </span>
              {measured[variant] ? formatMetric(values[variant], metric.unit) : (
                <span className="text-muted-foreground">{runs[variant].length > 0 ? 'not measurable' : 'not run'}</span>
              )}
              {measured[variant] && runs[variant].length > 1 && (
                <span className="block text-xs text-muted-foreground">
                  {formatMetric(Math.min(...samples(variant)), '')}–{formatMetric(Math.max(...samples(variant)), metric.unit)}
                </span>
              )}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
