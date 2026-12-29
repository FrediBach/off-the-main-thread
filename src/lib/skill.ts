import type { Chapter, SlideDef } from './bench/types'

export const SKILL_NAME = 'web-performance'

export const SHARED_INSTRUCTION = 'Confirm this is the bottleneck. Preserve behaviour. Compare the same input before and after, and report any cost or missing measurement.'

export const standalonePrompt = (prompt: string) => `${SHARED_INSTRUCTION} ${prompt}`

const INTRO = `---
name: ${SKILL_NAME}
description: Finds and fixes performance problems in web front ends. Use when a page freezes, stutters, scrolls or types with a delay, opens slowly, shifts unexpectedly, uses too much memory or misses frames, and when writing or reviewing code that handles large lists, heavy computation, streamed data, autosave, React state, range filters, slow first uses, animations, images, canvas drawing, web workers, WebAssembly or WebGPU.
---

# Web performance

## Choose the user-visible metric first

- When field data exists, check the 75th percentile of Largest Contentful Paint (LCP), Interaction to Next Paint (INP) and Cumulative Layout Shift (CLS) separately for mobile and desktop. Reproduce a slow route and interaction on representative hardware. Keep local timings separate from field percentiles.
- For a slow click, tap or key, use a real interaction trace. Separate input delay before handlers, processing duration and presentation delay until the next paint. Check for earlier tasks, expensive callbacks and rendering work respectively.
- For delayed typing, measure input to paint and the last key to the final correct result.
- For imports, measure responsiveness during the job and time to completion separately.
- For slow opening, inspect cold and repeat navigations. Trace the request waterfall, unused JavaScript, blocking styles and fonts, third-party scripts, compression and cache headers. Identify the LCP element and separate server response, discovery delay, download and render delay. Check layout shifts during loading and later interactions.
- For a slowdown after repeated use, repeat the same open, use and close cycle. Compare retained memory after collection, detached DOM nodes and listeners, cache size, allocations and garbage collection pauses.
- Check for unnecessary work. Cancel obsolete requests, bound queues and pause invisible visual updates. Protect shared requests, pending writes and required background processing.
- Record frame gaps and long tasks separately. Excess frame time over 50 ms sums the portion of each animation callback gap above 50 ms. Two 70 ms gaps contribute 40 ms. A long task measures uninterrupted main-thread work. A frame gap can include multiple tasks and waiting.

## How to measure

- In Chrome DevTools, open Performance, start recording, reproduce one slow interaction and stop. Select it in Interactions to find the longest phase. Zoom into that interval on Main and use Bottom-up to identify expensive calls.
- To time a specific operation, capture \`const start = performance.now()\` just before it and call \`performance.measure('match orders', { start })\` immediately afterwards. Inspect Timings in the trace. This measures elapsed time through the call, excluding any later paint. Repeat the comparison without recording to check for profiler overhead.
- For real visits, [web-vitals](https://github.com/GoogleChrome/web-vitals) provides \`onINP\`, \`onLCP\` and \`onCLS\`. Register each once per page with the app’s reporting callback. Use \`web-vitals/attribution\` for the INP phase breakdown. A single local click cannot establish field INP.

## Review only

Leave files unchanged. Cite the location and observable code behaviour. Without a trace, label timing hypotheses as unmeasured and propose a reproduction with realistic data, the action to take and the metric to capture. Describe possible fixes conditionally.

## Implementation

${SHARED_INSTRUCTION}

1. Reproduce the problem in a production build. Record a trace and locate the cost in network, memory, script, layout, paint, messaging or drawing. Flag missing measurements and avoid speculative rewrites.
2. Do less work first. Apply only rules that match the cause, starting with the simplest. Treat sizes such as 100 KB and 10,000 marks as starting points to test on target devices. Ask before adding a dependency, build step or response header.
3. Change one thing at a time. Check results, keyboard use, screen readers and reduced motion. Repeat comparisons on the same device and build, alternate order, and report medians and ranges. Include setup costs or state exclusions. If gains are lost in the noise, undo only your own experiment and preserve other edits.

Example report from the CSV demo with 500,000 rows

> Moving parsing to a worker reduced the median longest frame from 246 to 18 ms over five runs per version. Completion times overlapped. Worker startup was excluded, so the first import still needs a cold-start check.

## Don’t reinvent the wheel

Check browser APIs and existing dependencies first. Before writing custom code, look for a maintained library that fits the measured bottleneck.

- For long lists, consider [TanStack Virtual](https://tanstack.com/virtual/latest). For batching or throttling updates, consider [TanStack Pacer](https://tanstack.com/pacer/latest).
- For calls to one worker, consider [Comlink](https://github.com/GoogleChromeLabs/comlink). For independent jobs across several workers, consider [workerpool](https://github.com/josdejong/workerpool).
- For local analytics, try [DuckDB-Wasm](https://duckdb.org/docs/current/clients/wasm/overview) before writing a query engine. For custom numeric loops, consider [AssemblyScript](https://www.assemblyscript.org/) for WebAssembly or [TypeGPU](https://docs.swmansion.com/TypeGPU/) for parallel GPU work.

Check maintenance and browser support. Explain what code the library replaces and weigh the savings against download size, startup time and data transfers.
`

/** When to turn to a chapter. Shown above its rules in the skill. */
const CHAPTER_HINTS: Record<Chapter, string> = {
  'Main thread': 'Start here. Less work beats work moved elsewhere.',
  'Modern CSS': 'For layout, visibility and animation that a script handles today. Check which browsers the project supports.',
  'Web Workers': 'For computation that is necessary but blocks the page. Workers cannot touch the DOM, and every message has a cost.',
  'Ahead of time': 'For waits that remain when the work itself cannot be made fast enough. It adds work, so use it only if the result is used often or the next step is likely, and only for work without side effects.',
  Loading: 'For slow navigation, late content or a shifting page. Test fresh navigations as well as repeat visits.',
  Memory: 'For long sessions, recurring allocations and work that outlives what the user sees.',
  WebAssembly: 'For long loops over numbers that stay too slow in well-written JavaScript.',
  WebGPU: 'For very large amounts of parallel work or drawing. It takes the most code, and some devices do not have it.',
}

/** Combines the prompts of all slides into one SKILL.md. */
export function buildSkill(slides: Pick<SlideDef, 'chapter' | 'agent'>[]): string {
  const chapters = [...new Set(slides.map((slide) => slide.chapter))].map((chapter) => {
    const rules = slides
      .filter((slide) => slide.chapter === chapter)
      .map(({ agent }) => `### ${agent.title}\n\n${agent.prompt}\n`)
    return [`## ${chapter}\n\n${CHAPTER_HINTS[chapter]}\n`, ...rules].join('\n')
  })
  return [INTRO, ...chapters].join('\n')
}
