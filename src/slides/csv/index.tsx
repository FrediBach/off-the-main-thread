import { meta } from './meta'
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
  ...meta,
  question: 'Can you select text during the import? Compare the longest frame and the total import time.',
  problem: 'When you upload a year of orders, the app parses the file, checks each row and adds up the revenue. While the main thread does this work, the tab stops responding.',
  fix: 'Send the File to a worker. A File or Blob only passes a reference, so this costs very little. Let the worker read and parse the file. Ask it to return a short summary.',
  caveat: 'The page can stay responsive even if the import takes just as long. These times exclude worker startup. Return only what the page needs to show. If you copy every row back, the page can freeze again.',
  library: {
    name: 'Papa Parse',
    url: 'https://www.papaparse.com/docs',
    description: 'can parse a file in a worker. For a summary like this one, run the parser inside your own worker and send back only the totals.',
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
  Stage,
}
