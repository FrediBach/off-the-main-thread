/** The rows to render: those in view, plus a few on either side. `to` is exclusive. */
export function visibleRange(scrollTop: number, viewHeight: number, rowHeight: number, count: number, extra: number) {
  const from = Math.max(0, Math.floor(scrollTop / rowHeight) - extra)
  const to = Math.min(count, Math.ceil((scrollTop + viewHeight) / rowHeight) + extra)
  return { from: Math.min(from, to), to }
}
