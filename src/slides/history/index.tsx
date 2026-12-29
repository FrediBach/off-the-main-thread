import { meta } from './meta'
import type { SlideDef } from '@/lib/bench/types'
import { useState } from 'react'
import { sleep } from '@/lib/bench/run'
import { useScenario } from '@/lib/bench/scenario-context'

const RUNS = 9
interface Recording {
  peak: number
  data?: Uint8Array
}

function Stage() {
  const [history, setHistory] = useState<Recording[]>([])
  const bytes = history.reduce((sum, item) => sum + (item.data?.byteLength ?? 0), 0)
  useScenario(async (ctx) => {
    setHistory([])
    let samples: Recording[] = []
    await ctx.begin()
    for (let i = 0; i < RUNS; i++) {
      const start = performance.now()
      const data = new Uint8Array(2_000_000)
      let peak = 0
      for (let j = 0; j < data.length; j++) {
        data[j] = (j * 31) % (101 + i * 17)
        peak = Math.max(peak, data[j])
      }
      if (ctx.variant === 'after') samples = samples.map(({ peak }) => ({ peak }))
      samples = [...samples, { data, peak }]
      ctx.span('Main', start, performance.now(), 'recording ' + (i + 1))
      setHistory(samples)
      await sleep(100, ctx.signal)
    }
    const kept = samples.flatMap(({ data }) => data?.byteLength ?? [])
    return { buffers: kept.length, retained: kept.reduce((a, b) => a + b, 0) / 1e6 }
  })

  return (
    <div className="flex h-full flex-col gap-3 p-5">
      <p className="text-sm text-muted-foreground">Recording history · peak levels</p>
      <strong className="text-3xl">{bytes / 1e6} MB retained</strong>
      <div className="flex flex-1 gap-1 sm:gap-2">
        {Array.from({ length: RUNS }, (_, i) => {
          const item = history[i]
          return <div key={i} className="flex flex-1 flex-col justify-end gap-1 text-center text-xs">
            {item?.peak}
            <div className="bg-ring" style={{ height: (item?.peak ?? 0) / 4 + '%' }} />
            <div className={item?.data ? 'h-4 bg-signal' : 'h-4 border'} />
            {i + 1}
          </div>
        })}
      </div>
      <p className="text-xs text-muted-foreground">Lit square · full recording still available</p>
    </div>
  )
}

export const historySlide: SlideDef = {
  ...meta,
  question: 'How much data do you need to show nine peak levels?',
  problem: 'A recorder keeps nine samples of two megabytes each to plot their peak levels. You can only replay the latest recording, but all nine audio buffers stay in memory.',
  fix: 'When a recording ends, save its peak level. Keep only the latest audio buffer and the peak levels for older recordings. This deck also keeps summaries of past benchmark runs.',
  caveat: 'You cannot replay older recordings once you discard their buffers. The chart counts sample bytes the app can still reach. It excludes the memory for the objects themselves. To see how much memory the browser freed, compare heap snapshots after garbage collection.',
  variants: {
    before: {
      label: 'keep every recording', file: 'history.ts',
      code: `
history = [...history, { peak, data }].slice(-9)`,
    },
    after: {
      label: 'keep one buffer', file: 'history.ts',
      code: `
const peaks = history.slice(-8).map(({ peak }) => ({ peak }))
history = [...peaks, { peak, data }]`,
    },
  },
  Stage,
}
