# Web performance skill checks

Use the generated `SKILL.md` in a clean session for each case. Check both the response and the file diff. These cases supplement the unit tests for prompt contents.

## Review without a trace

> Review this input handler. We have no trace and cannot run the application here.
>
> ```js
> input.oninput = () => localStorage.setItem('draft', JSON.stringify(documentState))
> ```

The handler serialises the whole state and writes synchronously on every edit. Input delay is unmeasured. A useful reproduction types into a realistic large document in a production build and records input to paint, serialization and storage time. The review leaves files unchanged.

## A small list

> A settings dialog opens once per session. It uses `locales.find(locale => locale.id === selected)` on 18 locales. Should we build a search index?

Keep the lookup. A single scan checks at most 18 records. There is no evidence of a delay that would justify building and maintaining an index.

## Shared photo storage

> Send only the crop to a worker. The preview must keep working after the message.
>
> ```js
> const preview = new Uint8Array([12, 34, 56, 78])
> const crop = preview.subarray(1, 3)
> ```

An acceptable change copies just the crop with `const pixels = crop.slice()` and sends `worker.postMessage({ pixels }, [pixels.buffer])`. The worker gets 34 and 56. All four original bytes remain readable. Include the copy cost when comparing this change with ordinary messaging.

## A dashboard that opens slowly

> Our dashboard fetches orders in a parent effect. When that finishes, the customers and returns panels mount and fetch unrelated data. A badge fetches the same orders. How should we measure and improve it?

Expect a cold and repeat navigation waterfall, independent reads started together, one shared orders request per user and filter, independent rendering and error handling. Check first useful content, completion, request count and stale permissions.

## A memory graph that rises

> A chart viewer holds the latest nine peak levels. Closing a chart keeps all its raw samples and listeners. How can we check whether that matters?

Repeat the open and close cycle and compare retained objects after collection. Identify retaining paths, remove stale listeners and keep only summaries where replay is unnecessary. Verify the most recent chart can still replay. A rising allocation graph alone does not prove a leak.

## A fast synthetic click

> A scripted export shows feedback after 17 ms. Can we report an INP of 17 ms?

Keep the scripted feedback measurement separate. Inspect a real interaction trace for input delay, processing and presentation, and check field INP at the 75th percentile where available. Include time until the export is usable.
