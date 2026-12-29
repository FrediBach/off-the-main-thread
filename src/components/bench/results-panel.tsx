import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { clearRuns, isMeasurable, medianMetric, useRuns } from '@/lib/bench/results'
import { type Params, type SlideDef, VARIANT_NAME, type VariantId } from '@/lib/bench/types'
import { formatMetric } from '@/lib/format'
import { MetricBars } from './metric-bars'
import { RunTimeline } from './run-timeline'

const VARIANTS: VariantId[] = ['before', 'after']

export function ResultsPanel({ slide, params }: { slide: SlideDef; params: Params }) {
  const runs = useRuns(slide.id, params)
  const [asTable, setAsTable] = useState(false)
  const latest = VARIANTS.flatMap((v) => runs[v].at(-1) ?? [])
  const labels = {
    before: `${VARIANT_NAME.before}: ${slide.variants.before.label}`,
    after: `${VARIANT_NAME.after}: ${slide.variants.after.label}`,
  }

  if (latest.length === 0) {
    return (
      <section aria-label="Results" className="display px-5 py-12 text-center text-sm text-muted-foreground">
        No measurements yet. Compare both versions to see the graphs.
      </section>
    )
  }

  // Leave a little headroom so the tallest frame is not flush with the top.
  const maxTime = Math.max(...latest.map((r) => Math.max(r.duration, ...r.frames.map((f) => f.start + f.duration))))
  const maxFrame = Math.max(LONG_ENOUGH, ...latest.flatMap((r) => r.frames.map((f) => f.duration)))

  return (
    <section aria-label="Results" className="display">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b px-4 py-2 text-sm">
        {VARIANTS.map((variant) => (
          <span key={variant} className="flex items-center gap-2">
            <span className="size-2" style={{ background: `var(--${variant})` }} />
            {labels[variant]}
            <span className="shrink-0 text-muted-foreground">
              {runs[variant].length > 1 ? `median of ${runs[variant].length} runs` : runs[variant].length === 1 ? '1 run' : 'not run'}
            </span>
          </span>
        ))}
        <span className="ml-auto flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setAsTable(!asTable)}>
            {asTable ? 'Show graphs' : 'Show table'}
          </Button>
          <Button variant="outline" size="sm" onClick={() => clearRuns(slide.id, params)}>
            Clear
          </Button>
        </span>
      </div>
      {asTable ? (
        <div className="px-3 py-1">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Metric</TableHead>
                {VARIANTS.flatMap((v) => [
                  <TableHead key={v} className="text-right">{VARIANT_NAME[v]}</TableHead>,
                  <TableHead key={`${v}-range`} className="text-right">Range</TableHead>,
                ])}
              </TableRow>
            </TableHeader>
            <TableBody>
              {slide.metrics.map((metric) => (
                <TableRow key={metric.key}>
                  <TableCell>{metric.label}</TableCell>
                  {VARIANTS.flatMap((v) => {
                    const values = runs[v].map((r) => r.metrics[metric.key] ?? 0)
                    const cell = 'text-right'
                    return values.length === 0 || !isMeasurable(runs[v], metric.key)
                      ? [<TableCell key={v} className={cell}>{values.length === 0 ? 'not run' : 'not measurable'}</TableCell>, <TableCell key={`${v}-range`} />]
                      : [
                          <TableCell key={v} className={cell}>{formatMetric(medianMetric(runs[v], metric.key), metric.unit)}</TableCell>,
                          <TableCell key={`${v}-range`} className={`${cell} text-muted-foreground`}>
                            {formatMetric(Math.min(...values), '')} to {formatMetric(Math.max(...values), '')}
                          </TableCell>,
                        ]
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <>
          <div className="grid gap-x-8 gap-y-5 px-4 py-3.5 sm:grid-cols-[repeat(auto-fit,minmax(155px,1fr))]">
            {slide.metrics.map((metric) => (
              <MetricBars key={metric.key} metric={metric} runs={runs} labels={labels} />
            ))}
          </div>
          <div className="border-t px-4 py-3.5">
            <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
              {latest.map((result) => (
                <RunTimeline key={result.variant} result={result} title={labels[result.variant]} maxTime={maxTime} maxFrame={maxFrame} />
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Lower is better unless marked. The timelines show the latest run of each version, on the same scale. A frame’s block is as wide and as tall as the time it took; coloured frames exceed 50 ms.
            </p>
          </div>
        </>
      )}
    </section>
  )
}

/** Keeps a run of perfect 8 ms frames from being magnified into something that looks bad. */
const LONG_ENOUGH = 60
