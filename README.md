# Off the main thread

Interactive slides about web performance. Each slide takes one real problem, shows the slow version and the fix side by side, and measures both on your machine. Each slide also has a short prompt for a coding agent, and the last slide combines them into one performance skill.

| Chapter | Slides |
| --- | --- |
| Main thread | Algorithm before threads, streamed chat answers, state placement in React, layout thrashing, long tables, slicing a long DOM loop, autosave |
| Modern CSS | `content-visibility`, container queries, scope of CSS variables, animations off the main thread, scroll-driven animations |
| Web Workers | CSV import, keeping results in the worker, streaming rows, search as you type, transferables, image decoding, worker pool, batching messages, OffscreenCanvas, SharedArrayBuffer |
| Ahead of time | Running totals for date ranges, search index built when idle, next photo decoded in advance, reports calculated on hover |
| WebAssembly | Photo blur with SIMD, semantic search with SIMD, copying strings into WASM |
| WebGPU | Heatmap in a compute shader, force-directed graph, scatter plot with a million points |
| For agents | All prompts as one `SKILL.md`, to copy or download |

## Run it

Needs Node 22.12 or newer (`nvm use` picks the version in `.nvmrc`).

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

All of these first compile `assembly/index.ts` to `src/wasm/kernels.wasm` with AssemblyScript. No other toolchain is needed.

Keys: `←` `→` change slide, `1` and `2` switch version, `C` compares both, `Home` returns to the overview.

## Hosting

`SharedArrayBuffer` needs a cross-origin isolated page. Send these headers with every response:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Vite sends them in development and preview. `vercel.json` covers Vercel, `public/_headers` covers Netlify and Cloudflare Pages. Without them, only the shared memory slide stops working. The WebGPU slides need a browser with WebGPU, and explain that if it is missing.

The link preview in `index.html` contains the address `https://off-the-main-thread.vercel.app/`. Change it there if the deck moves.

## How measuring works

- A run records every animation frame on the main thread, plus the stretches of work each slide reports for the main thread, workers and GPU.
- Setup is not timed: generating data, starting workers, compiling WASM and shaders.
- Bars show the median of up to nine runs at the same settings. The ticks are the single runs.
- A single run can catch a garbage collection pause left over from the previous one. Compare a few times before you trust a small difference.
- Animations that CSS runs off the main thread cannot be observed from JavaScript. The results say “not measurable” there instead of showing a zero. To see the difference, block the page with the button on the slide.
- The slide on streamed rows imitates a network of 50 Mbit/s. Parsing and rendering are real.
- Runs are discarded if the tab goes to the background, because browsers pause frames there.
- The meters in the top navigation show how much each fix improved the first metric of its slide, on a logarithmic scale: each of the six segments stands for about three times more, and all are lit at 1,000×. They are stored results from one machine, in `src/slides/measured.ts`, and do not change when you run a slide. A slide without a meter cannot be measured from JavaScript.
- Numbers depend on the machine, the browser, the power mode and what else is running. Compare the two versions, not two computers.

## Add a slide

1. Create `src/slides/<name>/index.tsx` and export a `SlideDef` (see `src/lib/bench/types.ts`): the text, the agent prompt, both code samples, the settings and the metrics.
2. Write a `Stage` component for the demo and describe the measured run with `useScenario`:

   ```tsx
   useScenario(async (ctx) => {
     // Untimed setup
     await ctx.begin()
     const start = performance.now()
     if (ctx.variant === 'before') slowVersion()
     else await fastVersion()
     ctx.span('Main', start, performance.now(), 'what it did')
     return { myMetric: 42 } // total, longestFrame and blocked are added for you. Leave out what you cannot measure
   })
   ```

   The stage is shown on a dark display in both themes. Use the colour tokens (`bg-heat-low`, `text-muted-foreground`), and `themeColor()` for a canvas: it reads the `--display-*` values in `src/index.css`.

3. Add it to the list in `src/slides/index.ts`. Its `agent` prompt then becomes part of the skill, which `src/lib/skill.ts` builds from all slides.
4. Compare both versions a few times in the production build and add the medians of the first metric to `src/slides/measured.ts`, for the meter in the navigation.

For workers, `expose()` in `src/lib/worker-server.ts` and `useWorkerClient()` in `src/lib/worker-client.ts` give you typed calls with timing included. Keep the workload in its own file, so both versions run the same code and it can be tested without a browser.
