import { useRef, useState } from 'react'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'
import { useWorkerClient } from '@/lib/worker-client'
import type { CsvApi } from './csv.worker'
import { type ImportSummary, importOrders } from './orders'

function Stage() {
  const worker = useWorkerClient<CsvApi>(() => new Worker(new URL('./csv.worker.ts', import.meta.url), { type: 'module' }))
  const file = useRef<{ rows: number; blob: Blob } | null>(null)
  const [state, setState] = useState<{ status: string; size?: number; summary?: ImportSummary }>({ status: 'Ready to import' })

  useScenario(async (ctx) => {
    const { rows } = ctx.params
    if (file.current?.rows !== rows) {
      setState({ status: 'Preparing the file (not timed)' })
      file.current = { rows, blob: (await worker().call('generate', rows)).value }
    }
    const { blob } = file.current
    setState({ status: 'Importing…', size: blob.size })
    await ctx.begin()

    let summary: ImportSummary
    if (ctx.variant === 'before') {
      const text = await blob.text()
      const start = performance.now()
      summary = importOrders(text)
      ctx.span('Main', start, performance.now(), 'parse and sum')
    } else {
      const reply = await worker().call('import', blob)
      ctx.span('Worker', reply.start, reply.end, 'read, parse and sum')
      summary = reply.value
    }
    await ctx.end()
    setState({ status: 'Imported', size: blob.size, summary })
  })

  const top = state.summary?.countries[0].revenue ?? 1
  return (
    <div className="flex h-full flex-col px-4 py-3 text-sm">
      <div className="flex justify-between">
        <span className="font-medium">orders-2026.csv</span>
        <span className="text-muted-foreground">
          {state.size ? `${formatNumber(state.size / 1e6)} MB, ` : ''}{state.status}
        </span>
      </div>
      {state.summary ? (
        <div className="mt-3 min-h-0 overflow-auto">
          <table className="w-full min-w-max">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="w-20 pb-1 font-normal">Country</th>
                <th className="pb-1 font-normal">Revenue</th>
                <th className="w-32 pb-1 text-right font-normal">CHF</th>
                <th className="w-24 pb-1 text-right font-normal">Orders</th>
              </tr>
            </thead>
            <tbody>
              {state.summary.countries.map((country) => (
                <tr key={country.country}>
                  <td className="py-[3px]">{country.country}</td>
                  <td><div className="h-2.5 rounded-r-[4px] bg-ring" style={{ width: `${(country.revenue / top) * 100}%` }} /></td>
                  <td className="text-right">{formatNumber(Math.round(country.revenue))}</td>
                  <td className="text-right">{formatNumber(country.orders)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="m-auto max-w-[44ch] text-center text-muted-foreground">
          Run an import and watch the frame strip below. Try to select some text while it runs.
        </p>
      )}
    </div>
  )
}

export const csvSlide: SlideDef = {
  id: 'csv-import',
  chapter: 'Web Workers',
  title: 'A CSV import locks up the tab',
  question: 'Can you select text during the import? Watch the longest frame and the time to finish.',
  problem: 'Someone uploads a year of orders. Your code parses the file, checks each row and sums the revenue. That is pure computation, and while it runs on the main thread nothing else in the tab responds.',
  fix: 'Hand the File to a worker and do everything there. A File or Blob is only a reference, so sending it costs almost nothing. The worker reads and parses it, then posts back a small summary.',
  caveat: 'A worker can keep the page responsive even when the import takes just as long. Starting the worker takes time and is excluded here. Send back the result you need to show, not every parsed row, or copying the rows will freeze the page instead.',
  agent: {
    title: 'Move computation to a worker',
    prompt: 'If parsing, checking or summing up data blocks the main thread for more than 50 ms, move the whole step into a module worker. Send the `File` or `Blob` itself and read it there. Post back only the result the page shows, never all parsed rows. Handle worker errors, and keep the computation in its own module so it can be tested without a worker. Report the observed changes in responsiveness and completion time separately. Include a cold start.',
  },
  variants: {
    before: {
      label: 'parse on the main thread',
      file: 'import.ts',
      code: `
input.onchange = async () => {
  const text = await input.files[0].text()

  // Nothing else runs until this returns.
  const summary = importOrders(text)
  render(summary)
}`,
    },
    after: {
      label: 'parse in a worker',
      file: 'import.ts and csv.worker.ts',
      code: `
// import.ts
const worker = new Worker(
  new URL('./csv.worker.ts', import.meta.url),
  { type: 'module' },
)
input.onchange = () => worker.postMessage(input.files[0])
worker.onmessage = (event) => render(event.data)

// csv.worker.ts
self.onmessage = async (event) => {
  const text = await event.data.text()
  self.postMessage(importOrders(text))
}`,
    },
  },
  params: [{
    id: 'rows', label: 'File size', initial: 500000,
    options: [100000, 500000, 1000000].map((value) => ({ value, label: `${formatNumber(value)} rows` })),
  }],
  metrics: [
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'blocked', label: 'Excess frame time over 50 ms', unit: 'ms', better: 'lower' },
    { key: 'total', label: 'Time to finish', unit: 'ms', better: 'lower' },
  ],
  Stage,
}
