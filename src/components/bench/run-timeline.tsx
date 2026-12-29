import { useMemo, useState } from 'react'
import { LONG_FRAME } from '@/lib/bench/frames'
import type { RunResult, Span } from '@/lib/bench/types'
import { formatMetric } from '@/lib/format'
import { useWidth } from '@/lib/use-size'

const FRAME_HEIGHT = 56
const AXIS_HEIGHT = 18
const GUTTER = 64

/** Joins spans on the same lane that are too close to tell apart on screen. */
function mergeSpans(spans: Span[], gap: number) {
  const merged: (Span & { count: number })[] = []
  for (const span of [...spans].sort((a, b) => a.start - b.start)) {
    const last = merged.at(-1)
    if (last && !last.point && !span.point && span.start - last.end < gap) {
      last.count++
      last.end = Math.max(last.end, span.end)
      if (last.label !== span.label) last.label = undefined
    } else merged.push({ ...span, count: 1 })
  }
  return merged
}

function niceTicks(max: number): number[] {
  const raw = max / 4
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? raw
  return Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step)
}

interface Props {
  result: RunResult
  title: string
  /** Shared by both variants, so the two charts can be compared directly. */
  maxTime: number
  maxFrame: number
}

export function RunTimeline({ result, title, maxTime, maxFrame }: Props) {
  const [ref, width] = useWidth()
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null)
  const plot = Math.max(0, width - GUTTER)
  const x = (time: number) => GUTTER + (time / maxTime) * plot
  const y = (ms: number) => (Math.min(ms, maxFrame) / maxFrame) * (FRAME_HEIGHT - 2)
  const fill = `var(--${result.variant})`

  const lanes = useMemo(() => {
    const names = [...new Set(result.spans.map((s) => s.lane))]
    names.sort((a, b) => Number(b === 'Main') - Number(a === 'Main') || a.localeCompare(b, 'en', { numeric: true }))
    const gap = plot > 0 ? maxTime / plot : 0
    return names.map((name) => ({ name, spans: mergeSpans(result.spans.filter((s) => s.lane === name), gap) }))
  }, [result, plot, maxTime])

  const laneHeight = lanes.length > 4 ? 9 : 16
  const lanesTop = FRAME_HEIGHT + 8
  const bottom = lanesTop + lanes.length * laneHeight
  const height = bottom + AXIS_HEIGHT

  const hover = (text: string) => ({
    onPointerMove: (event: React.PointerEvent<SVGElement>) => {
      const box = event.currentTarget.ownerSVGElement!.getBoundingClientRect()
      setTip({ x: event.clientX - box.left, y: event.clientY - box.top, text })
    },
    onPointerLeave: () => setTip(null),
  })

  return (
    <figure className="min-w-0">
      <figcaption className="mb-1 flex items-center gap-2 text-sm">
        <span className="size-2" style={{ background: fill }} />
        {title}
      </figcaption>
      <div ref={ref} className="relative">
        {width > 0 && (
          <svg width={width} height={height} className="block text-[11px]" role="img" aria-label={`Frames and thread activity, ${title.toLowerCase()}`}>
            <text x={0} y={y(LONG_FRAME) >= 14 && y(LONG_FRAME) < 20 ? FRAME_HEIGHT - 1 : FRAME_HEIGHT - 3} className="fill-muted-foreground">Frames</text>
            {niceTicks(maxTime).map((tick) => (
              <g key={tick}>
                <line x1={x(tick)} x2={x(tick)} y1={0} y2={bottom} stroke="var(--grid)" />
                <text x={x(tick)} y={height - 4} textAnchor={tick === 0 ? 'start' : x(tick) > width - 24 ? 'end' : 'middle'} className="fill-muted-foreground">
                  {formatMetric(tick, tick === 0 ? '' : 'ms')}
                </text>
              </g>
            ))}
            {result.frames.map((frame, i) => {
              const long = frame.duration > LONG_FRAME
              const h = Math.max(1, y(frame.duration))
              const left = x(frame.start)
              const right = Math.min(width, x(frame.start + frame.duration))
              return (
                <rect
                  key={i}
                  x={left}
                  y={FRAME_HEIGHT - h}
                  width={Math.max(0.5, right - left - (right - left > 3 ? 1 : 0))}
                  height={h}
                  fill={long ? fill : 'var(--ring)'}
                  {...hover(`Frame took ${formatMetric(frame.duration, 'ms')}`)}
                />
              )
            })}
            <line x1={GUTTER} x2={width} y1={FRAME_HEIGHT} y2={FRAME_HEIGHT} stroke="var(--border)" />
            {maxFrame > LONG_FRAME && (
              <>
                <line x1={GUTTER} x2={width} y1={FRAME_HEIGHT - y(LONG_FRAME)} y2={FRAME_HEIGHT - y(LONG_FRAME)} stroke="var(--muted-foreground)" strokeWidth={1.5} strokeDasharray="6 4" opacity={0.6} />
                {y(LONG_FRAME) >= 14 && (
                  <text x={GUTTER - 6} y={Math.max(10, FRAME_HEIGHT - y(LONG_FRAME) + 4)} textAnchor="end" className="fill-muted-foreground">50 ms</text>
                )}
              </>
            )}
            {lanes.map((lane, row) => {
              const top = lanesTop + row * laneHeight
              return (
                <g key={lane.name}>
                  {(laneHeight > 9 || row === 0 || row === lanes.length - 1) && (
                    <text x={0} y={top + laneHeight - (laneHeight > 9 ? 5 : 1)} className="fill-muted-foreground">{lane.name}</text>
                  )}
                  {lane.spans.map((span, i) => span.point ? (
                    <line
                      key={i}
                      x1={x(span.start)} x2={x(span.start)}
                      y1={top + 1} y2={top + laneHeight - 2}
                      stroke={fill} strokeWidth={1.5}
                      {...hover(`${lane.name} · ${span.label ?? 'update'} at ${formatMetric(span.start, 'ms')}`)}
                    />
                  ) : (
                    <rect
                      key={i}
                      x={x(span.start)}
                      y={top + 1}
                      width={Math.max(1, Math.min(width, x(span.end)) - x(span.start) - 0.5)}
                      height={laneHeight - 3}
                      fill={fill}
                      {...hover(span.count > 1
                        ? `${lane.name} · ${span.count} intervals`
                        : `${lane.name} · ${span.label ?? 'busy'}, ${formatMetric(span.end - span.start, 'ms')}`)}
                    />
                  ))}
                </g>
              )
            })}
          </svg>
        )}
        {tip && (
          <div
            className="pointer-events-none absolute z-10 rounded-sm border bg-secondary px-2 py-1 text-xs whitespace-nowrap shadow-sm"
            style={{ left: Math.min(tip.x + 10, Math.max(0, width - 190)), top: tip.y + 12 }}
          >
            {tip.text}
          </div>
        )}
      </div>
    </figure>
  )
}
