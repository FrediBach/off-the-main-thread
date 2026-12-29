# Off the main thread

42 interactive slides about web performance. Each slide takes one real problem, shows the slow version and the fix side by side, and measures both on your machine. Each slide also has a short prompt for a coding agent, and the last slide combines them into one performance skill.

| Chapter | Slides |
| --- | --- |
| Main thread | Algorithm before threads, streamed chat answers, state placement in React, layout thrashing, long tables, slicing a long DOM loop, autosave, instant feedback |
| Modern CSS | `content-visibility`, container queries, scope of CSS variables, animations off the main thread, scroll-driven animations |
| Web Workers | CSV import, keeping results in the worker, streaming rows, search as you type, transferables, image decoding, worker pool, batching messages, OffscreenCanvas, SharedArrayBuffer, backpressure, cancelling obsolete computation |
| Ahead of time | Running totals for date ranges, search index built when idle, next photo decoded in advance, reports calculated on hover |
| Loading | Code splitting, independent requests, discovering the main image early, reserving space for late content |
| Memory | Keeping summaries instead of full histories, reusing image buffers, pausing invisible charts |
| WebAssembly | Photo blur with SIMD, semantic search with SIMD, copying strings into WASM |
| WebGPU | Heatmap in a compute shader, force-directed graph, scatter plot with a million points |
| For agents | All prompts as one `SKILL.md`, to copy or download |

## Run it

Use Node 22.12+, 24 or 26+ for the full test suite.

```sh
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` then `npm run preview` | Production build. Use this one to present or to compare numbers |
| `npm test` | Unit tests, including WASM against JavaScript results |
| `npm run typecheck` | Types only |
| `npm run build` then `npm run test:e2e` | Chromium regression tests against the production build. Install the browser once with `npx playwright install chromium`. |

Development, build, typecheck and unit tests first compile `assembly/index.ts` to `src/wasm/kernels.wasm` with AssemblyScript. The browser tests start a local preview on port 4178.

Use `←` and `→` to change slide, `1` and `2` to switch version, `C` to compare both and `Home` to return to the overview. The first Tab offers a shortcut past the navigation. The presentation button keeps the primary graph, legend and trade-off together. Expand the other metrics or the code and agent prompt when needed.

For a short talk, follow slides 1, 6, 14, 16 and 29, then open the skill on slide 43. On slide 14 try selecting text during each import, then compare longest frame and completion time separately.

To refresh the new lessons’ reference numbers, run `REFERENCE_RUN=1 npm run test:e2e -- e2e/lessons.pw.ts` after a production build. This prints the tables from three alternating pairs at default settings.

## Hosting

`SharedArrayBuffer` needs a cross-origin isolated page. Send these headers with every response:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Vite sends them in development and preview. `vercel.json` covers Vercel, `public/_headers` covers Netlify and Cloudflare Pages. Without them, the shared memory slide can still run its message-based baseline. The WebGPU slides need a browser with WebGPU, and explain that if it is missing.

The link preview in `index.html` contains the address `https://off-the-main-thread.vercel.app/`. Change it there if the deck moves.

## How measuring works

- A run records gaps between animation callbacks, plus the work each slide reports for the main thread, workers and GPU. Excess frame time over 50 ms sums the excess of each gap. Two 70 ms gaps add 40 ms. A gap can include several tasks and waiting. A long task measures uninterrupted main-thread work.
- Setup such as generating data, starting workers and compiling WASM and shaders is outside the timer. The startup lessons create a new iframe document after the timer starts.
- The code splitting demo measures uncompressed module source from local blobs, with no network delay. The dashboard uses simulated request times. The main image uses a fresh URL per run and a 500 ms delay in the late version. The ticket panel arrives after 800 ms.
- Frame LCP and the single layout shift window describe the embedded page only. Where the browser provides no entries for LCP or lacks layout shift support, those cells show “not measurable”. Check a full navigation and real visits for site-wide Core Web Vitals. The export button reports individual click event timings where supported. Its automated benchmark measures a paint opportunity and completion separately.
- The memory lessons count buffer bytes retained or allocated by the example. Use a heap snapshot or allocation trace to inspect browser memory and collection pauses. History keeps nine metric samples and only the latest full timeline for each version and configuration.
- “This device” shows the median of up to nine runs per version at the same settings. Graphs include individual ticks and ranges for repeat runs. Overlap is descriptive and gives no statistical confidence level. Timeline ticks show individual events with no measured duration.
- A single run can catch a garbage collection pause left over from the previous one. Compare a few times before you trust a small difference. The 3× button runs three pairs, alternating which version runs first.
- Animations that CSS runs off the main thread cannot be observed from JavaScript. The results say “not measurable” there instead of showing a zero. To see the difference, block the page with the button on the slide.
- The slide on streamed rows imitates a network of 50 Mbit/s. Parsing and rendering are real.
- Runs are discarded if the tab goes to the background, because browsers pause frames there.
- The meters in the top navigation show how much each fix improved the first metric of its slide, on a logarithmic scale. Each of the six segments stands for about three times more. All light at 1,000×. Parity and regressions light none. The tooltips identify the reference machine and default settings. These medians in `src/slides/measured.ts` stay fixed when you run a slide.
- Numbers depend on the machine, the browser, the power mode and what else is running. Compare the two versions, not two computers.

## Add a slide

1. Create `src/slides/<name>/meta.ts` and export a `meta: SlideMeta` with the ID, chapter, title, prompt, settings and metrics. Keep this file free of demo imports. In `index.tsx` export a `SlideDef` that spreads `...meta` and adds the question, explanation, code samples and stage. See `src/slides/history` for a small example.
2. Write a `Stage` component for the demo and describe the measured run with `useScenario`:

   ```tsx
   useScenario(async (ctx) => {
     // Untimed setup
     await ctx.begin()
     const start = performance.now()
     if (ctx.variant === 'before') slowVersion()
     else await fastVersion()
     ctx.span('Main', start, performance.now(), 'what it did')
     await ctx.end() // Freeze total time and sample the last frame before cleanup.
     return { myMetric: 42 } // total, longestFrame and blocked are added for you. Leave out what you cannot measure
   })
   ```

   The stage is shown on a dark display in both themes. Use the colour tokens (`bg-heat-low`, `text-muted-foreground`), and `themeColor()` for a canvas: it reads the `--display-*` values in `src/index.css`.

3. Register the metadata and a dynamic import in `src/slides/index.ts`. The cover, navigation and skill can then render without importing demo implementations. Its `agent` prompt then becomes part of the skill, which `src/lib/skill.ts` builds from all slides.
4. Compare both versions a few times in the production build and add the medians of the first metric to `src/slides/measured.ts`, for the meter in the navigation. Record the device and any defaults that vary by device.

For workers, `expose()` in `src/lib/worker-server.ts` and `useWorkerClient()` in `src/lib/worker-client.ts` give you typed calls with timing included. Keep the workload in its own file, so both versions run the same code and it can be tested without a browser.
