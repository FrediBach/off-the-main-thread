export interface Measurement {
  /** Key of the slide's first metric when this was measured. */
  metric: string
  device?: string
  settings?: string
  before: number
  /** Null if the page cannot observe it. */
  after: number | null
}

/**
 * The first metric of each slide: medians of 3 to 5 runs at the initial settings.
 * Production build, Chrome 159, MacBook with M1 Pro (10 cores, 120 Hz), on battery, 28 December 2026.
 * Entries marked M3 Max use three alternating pairs in headless Chromium 159 (16 cores, 60 Hz),
 * production build, 29 December 2026. Values are rounded as in the results table.
 * The loading and memory examples ran at 1366 × 768. Buffer bytes use exact dimensions
 * before display rounding.
 * Measure again when a slide's workload, initial settings or first metric change.
 */
export const measured: Record<string, Measurement> = {
  'algorithm-first': { metric: 'total', before: 462, after: 2.1, device: 'M3 Max' },
  'streaming-answer': { metric: 'work', before: 1237, after: 95.4 },
  'state-placement': { metric: 'work', before: 14.29, after: 0.13 },
  'layout-thrashing': { metric: 'step', before: 485.2, after: 4.935 },
  'long-table': { metric: 'opened', before: 896.2, after: 9.86 },
  'yielding': { metric: 'longestFrame', before: 107.3, after: 14.18 },
  'autosave': { metric: 'work', before: 18, after: 0.52, device: 'M3 Max' },
  'instant-feedback': { metric: 'feedback', before: 162, after: 17, device: 'M3 Max' },
  'content-visibility': { metric: 'opened', before: 126.9, after: 11.79 },
  'container-queries': { metric: 'settled', before: 17.68, after: 14.17 },
  'css-variable-scope': { metric: 'work', before: 17.68, after: 0.5875 },
  'loading-animation': { metric: 'stuck', before: 507.5, after: null },
  'scroll-effects': { metric: 'stuck', before: 716.4, after: null },
  'csv-import': { metric: 'longestFrame', before: 297.6, after: 9.36 },
  'worker-results': { metric: 'longestFrame', before: 129.6, after: 8.715 },
  'streamed-rows': { metric: 'firstRow', before: 1845, after: 100.8 },
  'search-as-you-type': { metric: 'worstKey', before: 446, after: 17, device: 'M3 Max' },
  'transferables': { metric: 'copying', before: 146.5, after: 0.26 },
  'image-decoding': { metric: 'longestFrame', before: 161.3, after: 9.17 },
  'worker-pool': { metric: 'total', before: 2745, after: 296, device: 'M3 Max', settings: 'Pool of 15' },
  'batching': { metric: 'total', before: 200, after: 24, device: 'M3 Max' },
  'offscreen-canvas': { metric: 'chartFreeze', before: 205.2, after: 9.63 },
  'shared-memory': { metric: 'receiving', before: 251, after: 4, device: 'M3 Max' },
  'backpressure': { metric: 'longestFrame', before: 39, after: 17, device: 'M3 Max' },
  'cancel-obsolete': { metric: 'latency', before: 392, after: 225, device: 'M3 Max' },
  'running-totals': { metric: 'step', before: 32, after: 1.2 },
  'index-ahead': { metric: 'firstKey', before: 383, after: 17, device: 'M3 Max' },
  'next-photo': { metric: 'next', before: 131, after: 7.5 },
  'prepare-on-intent': { metric: 'click', before: 122, after: 5.2 },
  'code-splitting': { metric: 'initial', before: 179, after: 0.2, device: 'M3 Max' },
  'request-waterfall': { metric: 'total', before: 1383, after: 433, device: 'M3 Max' },
  'hero-discovery': { metric: 'ready', before: 516, after: 17, device: 'M3 Max' },
  'layout-stability': { metric: 'distance', before: 96, after: 0, device: 'M3 Max' },
  'retained-history': { metric: 'retained', before: 18, after: 2, device: 'M3 Max' },
  'reuse-buffers': { metric: 'bytes', before: 61.44, after: 1.28, device: 'M3 Max' },
  'pause-invisible': { metric: 'draws', before: 432, after: 72, device: 'M3 Max' },
  'photo-filter': { metric: 'blur', before: 197.6, after: 27.13 },
  'semantic-search': { metric: 'search', before: 35.85, after: 4.13 },
  'wasm-boundary': { metric: 'check', before: 241.7, after: 14.98 },
  'heatmap': { metric: 'update', before: 93.83, after: 15.1 },
  'force-graph': { metric: 'step', before: 135.7, after: 5.153 },
  'scatter-plot': { metric: 'fps', before: 20.3, after: 120 },
}
