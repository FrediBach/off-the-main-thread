# Off the main thread — slideshow and skill review

Reviewed 29 December 2026 at `e516d6f`. Slide numbers follow the deck. The cover is unnumbered and slide 33 delivers the generated `web-performance` skill.

**First, correct the examples on slides 7, 15, 16 and 17.** A failed save can leave the demo running indefinitely, the streaming example can drop the final record, and the search example can show results for an obsolete query. The skill’s transfer instructions can also lead an agent to generate a call that throws. Next, clarify [what the graphs measure](#measurement-and-interpretation) and [how to apply the skill](#make-the-generated-skill-easier-to-apply).

Keep the opening typing experiment, the progression from simpler algorithms to specialised hardware, and the consistent Problem, Fix and Trade-off sections. Generating the skill from the same 32 prompts is a good design. It gives each correction a single place to live.

## High priority — correctness and reuse

### 1. Finish the save or report failure on slide 7

I forced an IndexedDB write to abort in the optimised demo. The board showed “Saving failed” while the controls stayed on “Running…”. The [timer catches the rejection](src/slides/autosave/index.tsx#L81-L84), but the [scenario waits for a successful save](src/slides/autosave/index.tsx#L108-L115) with no remaining write scheduled. Separately, the [displayed example](src/slides/autosave/index.tsx#L168-L187) clears all pending edits as soon as it queues the writes. An abort would leave nothing to retry.

Await the final debounced write and propagate failure to the runner. In the sample and prompt, keep pending edits until the [transaction commits](https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction/complete_event). Clear only the revisions that committed. Test an aborted write, a successful retry and a second edit to the same shape while the first save is pending. Controls should recover in every case.

### 2. Preserve the final record on slide 15

Running the [displayed worker loop](src/slides/ndjson/index.tsx#L126-L140) with `1\n2` produced only `[1]`. Adding a trailing newline produced `[1, 2]`. The live worker already handles this correctly through [LineSplitter.end()](src/slides/ndjson/lines.ts#L12-L17). The [test suite](src/lib/workloads.test.ts#L224-L243) protects the helper alone.

Use the tested helper in the sample. Tell the agent to flush the decoder at end of stream, process any nonempty remainder and send a final update even inside the throttle interval. Check that both inputs give the same count and total, including when a multibyte character crosses a chunk boundary.

### 3. Reject stale search results on slide 16

I entered “headphones” and immediately replaced it with “tripod”. With “tripod” in the field, the demo showed “No matches”, then headphones, then tripods. The [queue](src/slides/search/index.tsx#L35-L52) replaces waiting queries but publishes every in-flight reply. The [sample](src/slides/search/index.tsx#L156-L174) does the same.

Increment a request ID on each edit, including clear. Publish results only for the current ID and show a pending state until it resolves. Add this instruction to the slide’s prompt, matching [slide 14](src/slides/json/index.tsx#L128-L132). Test rapid replacement and clearing while a reply is pending.

### 4. Specify what belongs in the transfer list on slide 17

The [prompt](src/slides/transfer/index.tsx#L112-L115) groups typed arrays with transferable objects and says to list large ones. In Chromium, passing `[pixels]` to a message port threw `DataCloneError`. With `[pixels.buffer]`, the receiver got all three test bytes and the sender’s view became empty. The [slide code](src/slides/transfer/index.tsx#L135-L143) is correct.

Use the same example in the skill and individual prompt. “Send the view in the message and transfer its backing `ArrayBuffer` with `worker.postMessage({ pixels }, [pixels.buffer])`. If other views still need the buffer, copy the required range into an owned buffer first.” See [MDN’s transfer example](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects).

## Measurement and interpretation

### Match the timer to the event the audience cares about

| Where | Finding | Recommended change |
| --- | --- | --- |
| [14 — first rows](src/slides/json/index.tsx#L59-L74) | “Time to first rows” ends before `setRows(first)`. | Rename it “First page received” or wait for the rows to commit and a paint opportunity, as in slide 15. |
| [24 — first search](src/slides/index-ahead/index.tsx#L59-L94) | Stale replies skip `setResult`, yet `all[0]` always supplies “First key to results”. In a browser run the first visible list appeared for `refu`, after three newer keys. | Time from the first key to the first displayed, current result. Test with a delayed first reply and refresh the stored reference measurement. |
| [4 — layout](src/slides/masonry/index.tsx#L37-L48) | “Forced layouts per step” is assigned the card count or 1. The browser never reports that count here. | Label this an estimate or count read-after-write sequences. Use a trace to verify actual layout events. |
| [11](src/slides/loader/index.tsx#L45), [12](src/slides/scrolling/index.tsx#L74) and [21](src/slides/offscreen/index.tsx#L103) — timelines | Each update gets an artificial 3 ms width. The [tooltip](src/components/bench/run-timeline.tsx#L118-L126) displays that width as elapsed work, sometimes including gaps between merged events. | Draw a tick for a timestamp. Show a duration only when both endpoints were measured. |

The [recorder](src/lib/bench/frames.ts#L55-L81) observes gaps between animation callbacks. “Time over 50 ms” sums each gap’s excess over 50 ms. A [long task](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceLongTaskTiming) measures uninterrupted main-thread activity. Call the deck’s metric “Excess frame time over 50 ms” and distinguish the two in the skill. For example, two 70 ms gaps contribute 40 ms to the chart.

The [runner](src/lib/bench/run.ts#L42-L67) also retains a whole frame that starts before `ctx.end()`. In a synthetic-clock test, adding 100 ms of cleanup after a 2 ms job left total time at 2 ms but changed the longest frame from 18 to 118 ms. [Slide 1](src/slides/join/index.tsx#L19-L24) builds another map and counts visits in that interval. Move bookkeeping to setup or after the final frame sample. Keep the last frame so real end-of-job stalls remain visible.

### Separate reference results from local runs

The [navigation meters](src/components/deck/deck-nav.tsx#L59-L83) use [stored medians](src/slides/measured.ts#L9-L16) from 3–5 runs on one M1 Pro. Slide 1 announced “620× lower” while my single local comparison showed “455× lower”. Both can be valid. Label the tooltip and accessible name “Reference run”, include the metric and default settings, and label the results panel “This device”. Explain the logarithmic segments once on the cover.

The [gain test](src/slides/gains.test.ts#L11-L16) requires every measured example to improve. The [meter](src/slides/gains.ts#L39-L44) lights at least one segment even for a regression. Test improvement, parity, regression and unavailable data separately.

The [“About the same” rule](src/lib/format.ts#L13-L21) uses a fixed ratio below 1.1 and ignores the spread of the runs. On slide 6, the longest frame in five optimised runs ranged from 17 to 184 ms. Offer repeated comparisons with alternating order and bring the range from the table into the graph when results vary this much.

### Make unavailable comparisons explicit

Without a WebGPU adapter, [“Compare both”](src/components/deck/slide-view.tsx#L19-L31) on slides 30–32 ran the CPU version alone. Pressing `C` did the same on slide 30. The [reason appears only when Optimised is selected](src/components/deck/slide-view.tsx#L59-L64). Show the reason beside the controls in either state, disable comparison and its shortcut while checking or unavailable, and keep the baseline runnable. Test the same path for missing shared memory and scroll timelines.

## Presentation and accessibility

**Give the audience a question before each run.** The [cover](src/components/deck/cover.tsx#L14-L25) says scrolling, typing and rendering share one thread. [Slide 12](src/slides/scrolling/index.tsx#L125-L130) explains why scrolling can continue while effects stall. A clearer opening is “When JavaScript keeps the main thread busy, your typing and visual updates can fall behind. Try it below.” Offer a short route through slides 1, 6, 13, 15 and 26, ending at the skill. Ask which change reduces work, keeps input responsive, shows something sooner or spends extra work in advance.

**Use slide 13 to teach the graphs.** In five pairs of runs with alternating order and the default 500,000 rows, the median longest frame fell from 246 ms to 18 ms. Median completion time moved from 246 ms to 242 ms, with overlapping ranges. Ask “Could you select text during the import?” and then “Did it finish sooner?” Put these questions beside the results and let the local numbers answer them.

| Observed in the rendered deck | Recommendation |
| --- | --- |
| At 1366 × 768, the bottom of the [results panel](src/components/bench/results-panel.tsx#L87-L103) fell between 933 and 1,052 px from the top across the 32 runs. The timeline key and trade-offs often required scrolling. | Provide a presentation view that puts the primary result, units, legend and one trade-off together. Keep code, extra charts and prompts expandable. |
| At 320 px the [header](src/components/deck/deck-nav.tsx#L22-L46) extended the page to 374 px. At 390 px the [search field on 24](src/slides/index-ahead/index.tsx#L100-L118) shrank to 26 px including padding and borders. The [heatmap on 30](src/slides/heatmap/index.tsx#L64-L76) overflowed its stage by 174 px. Slide 14 clipped customer IDs and slide 15’s last row crossed into the frame strip. | Collapse the wordmark earlier, give the search input its own row, scale the map and overlay together, and allow scrolling inside tables. Check populated states at 320 and 390 px. |
| On desktop it took 38 Tab presses to reach the first slide control from a fresh load. With reduced motion enabled, both [loader variants](src/slides/loader/styles.css#L29-L34) still moved automatically. | Add a skip link before the 33 navigation links, announce slide changes and completed runs, and start motion demos paused for users requesting reduced motion. Provide explicit playback so the lesson remains available. |

## Additional examples to align with the skill

| Slide | Finding and recommendation |
| --- | --- |
| [1 — customer lookup](src/slides/join/orders.ts#L39-L45) | With duplicate IDs, `find` returned the first customer and the map returned the last. The generated data has unique IDs. State that precondition in the sample or preserve the first entry and test duplicates and missing IDs. |
| [19 — worker pool](src/slides/pool/index.tsx#L80-L117) | With one reported core the displayed sample finished with 0 of 48 jobs processed. The [live demo](src/slides/pool/index.tsx#L12-L14) forces at least two workers and the prompt says at least one. Use one bounded sizing rule, retain input order and test 1, 2 and more cores than jobs. |
| [22 — shared prices](src/slides/shared/index.tsx#L69-L82) | “No messages, no copies, no garbage” overlooks the snapshot copy and per-draw image allocation. Say “The worker stops sending a message for every price update.” Compare against sending the latest state once per frame before recommending shared memory. |
| [23 — weekly revenue](src/slides/totals/sales.ts#L57-L63) | The chart extrapolates its last day to seven days. With the default two million sales, CHF 346,400.79 becomes CHF 2,424,805.53. The range total is correct. Plot the actual amount, mark the partial week and align its width with the day scale. Test that the bars sum to the annual total. |

## Make the generated skill easier to apply

1. **Separate diagnosis from editing.** The [introduction](src/lib/skill.ts#L5-L21) covers writing and reviewing, then instructs the agent to change code and undo noisy gains. Add a review-only path. Cite observable code behaviour, label timing hypotheses as unmeasured, propose a reproduction and leave files unchanged. For implementation work, limit rollback to the agent’s own experiment.
2. **Choose the user-visible metric first.** For delayed typing, measure input to paint and time to the final correct result. For imports, measure responsiveness and completion separately. For slow opening, check the request and rendering trace before choosing a technique. Treat the 100 KB storage and 10,000-mark drawing cutoffs as starting points to test. Limit [slide 18’s lazy-loading advice](src/slides/decode/index.tsx#L107-L110) to offscreen images. [Lazy-loading the largest visible image can delay its appearance](https://web.dev/articles/optimize-lcp).
3. **Keep individual prompts useful on their own.** [Copy](src/components/deck/agent-prompt.tsx#L7-L16) exports only the technique. Include a short shared instruction in the visible and copied text, once in the combined skill. For example, “Confirm this is the bottleneck. Preserve behaviour. Compare the same input before and after, and report any cost or missing measurement.” Replace predictions such as [“The total time goes up, so say so”](src/slides/yield/index.tsx#L101) with a request to report the observed direction.
4. **Test decisions as well as file assembly.** Keep the [prompt inclusion and frontmatter tests](src/lib/skill.test.ts#L5-L21). Try the skill on a review without a trace, a small list that needs no index and a photo buffer still used by another view. Expect the agent to flag missing measurements, leave the small list alone and preserve the other view’s data.

Give agents a short reporting example. Slide 13’s results above could read “With 500,000 rows, moving parsing to a worker reduced the median longest frame from 246 to 18 ms over five runs per version. Completion times overlapped. Worker startup was excluded, so the first import still needs a cold-start check.”

## Review coverage

The production build and all 36 unit tests passed in a temporary project copy. I read the slide content and all 32 generated rules, verified the downloaded `SKILL.md` matched the preview, and checked layouts at 320, 390, 1024, 1280 and 1366 px. Chromium 159 ran all default comparisons, including the baseline-only fallback on the three GPU slides. I ran those three optimised variants separately in Chrome for Testing with WebGPU available. These local timings illustrate how to read the demos. I did not validate other browser engines, run a screen reader or test automatic skill selection in an agent.
