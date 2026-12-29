import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { median, nextPaint } from '@/lib/bench/frames'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps } from '@/lib/bench/types'
import { formatMetric, formatNumber } from '@/lib/format'
import { loadKernels } from '@/lib/wasm'
import { yieldToMain } from '@/lib/yield'
import { DIMS, type Match, TOPICS, VectorIndex, articleTitle, topMatches } from './vectors'

const QUERIES = 12

function Stage({ variant, params, running }: StageProps) {
  const index = useRef<Promise<VectorIndex> | null>(null)
  const [ready, setReady] = useState(false)
  const [answer, setAnswer] = useState<{ topic: number; matches: Match[]; took: number } | null>(null)

  useEffect(() => {
    let live = true
    setReady(false)
    setAnswer(null)
    const loading = (async () => {
      const created = new VectorIndex(await loadKernels(), params.articles)
      for (let from = 0; from < params.articles && live; from += 500) {
        created.fill(from, from + 500)
        await yieldToMain()
      }
      created.scoreWasm() // Makes the browser prepare the optimised code before the first question.
      if (live) setReady(true)
      return created
    })()
    loading.catch(() => {}) // Surfaces when the scenario awaits it.
    index.current = loading
    return () => {
      live = false
    }
  }, [params.articles])

  const ask = async (topic: number, active = variant, variation = 0) => {
    const vectors = await index.current!
    vectors.setQuery(topic, variation)
    const start = performance.now()
    const matches = topMatches(active === 'before' ? vectors.scoreJs() : vectors.scoreWasm(), 5)
    const end = performance.now()
    setAnswer({ topic, matches, took: end - start })
    return { start, end }
  }

  useScenario(async (ctx) => {
    await index.current
    for (let i = 0; i < 3; i++) await ask(0, ctx.variant) // Compile before timing.
    await ctx.begin()
    const times: number[] = []
    for (let i = 0; i < QUERIES; i++) {
      ctx.signal.throwIfAborted()
      const { start, end } = await ask(i % TOPICS.length, ctx.variant, i)
      times.push(end - start)
      ctx.span('Main', start, end, `search ${i + 1}`)
      await nextPaint()
    }
    return { search: median(times), compute: times.reduce((a, b) => a + b, 0) }
  })

  return (
    <div className="flex h-full flex-col px-4 py-3 text-sm">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Questions">
        {TOPICS.map((topic, i) => (
          <Button key={topic.query} variant={answer?.topic === i ? 'secondary' : 'outline'} disabled={running || !ready} onClick={() => void ask(i).catch(() => {})}>
            {topic.query}
          </Button>
        ))}
      </div>
      {answer ? (
        <table className="mt-3 w-full">
          <thead className="text-left text-muted-foreground">
            <tr>
              <th className="pb-1 font-normal">Closest articles, found in {formatMetric(answer.took, 'ms')}</th>
              <th className="pb-1 text-right font-normal">Similarity</th>
            </tr>
          </thead>
          <tbody>
            {answer.matches.map((match) => (
              <tr key={match.index} className="border-t">
                <td className="py-1.5">{articleTitle(match.index)} <span className="text-muted-foreground">#{match.index + 1}</span></td>
                <td className="py-1.5 text-right">{match.score.toFixed(3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="m-auto text-muted-foreground">
          {ready ? 'Pick a question.' : `Preparing ${formatNumber(params.articles)} vectors…`}
        </p>
      )}
      <p className="mt-auto pt-2 text-xs text-muted-foreground">The vectors are synthetic, grouped by topic. A real app would get them from an embedding model.</p>
    </div>
  )
}

export const vectorsSlide: SlideDef = {
  id: 'semantic-search',
  chapter: 'WebAssembly',
  title: 'Searching by meaning takes longer than a frame',
  question: 'How much does SIMD change the search time?',
  problem: `A help centre searches by meaning, in the browser, so questions stay private and work offline. Each article is a vector of ${DIMS} numbers, and each question is compared with all of them. The search repeats as the user types and has to fit into a 16 ms frame. JavaScript has no SIMD, so it adds up the products one at a time.`,
  fix: 'Compute the similarities in WebAssembly, four numbers per instruction and sixteen per loop step. The vectors live in WASM memory from the start, so a search passes only a few pointers.',
  caveat: 'Both versions read the same memory here. If you copied the vectors into WASM for every search, the copy would eat the gain. Beyond a few hundred thousand vectors, use a real index such as HNSW so that you compare fewer of them.',
  agent: {
    title: 'Keep data in WebAssembly memory',
    prompt: 'When many queries run over the same large set of numbers, copy the data into WebAssembly memory once and pass only pointers and lengths for each query. Make one call for the whole search, not one per row. Create typed array views again after the memory grows, because growing detaches the old ones. Beyond a few hundred thousand vectors, propose an index such as HNSW instead of a faster full scan.',
  },
  variants: {
    before: {
      label: 'JavaScript loop',
      file: 'similarity.ts',
      code: `
for (let i = 0; i < count; i++) {
  let sum = 0
  for (let d = 0; d < 384; d++) {
    sum += query[d] * matrix[i * 384 + d]
  }
  scores[i] = sum
}`,
    },
    after: {
      label: 'WebAssembly with SIMD',
      file: 'assembly/index.ts (AssemblyScript)',
      code: `
// Four independent sums keep the CPU's pipelines full.
for (let o: usize = 0; o < bytes; o += 64) {
  a = add(a, mul(load(query + o), load(row + o)))
  b = add(b, mul(load(query + o, 16), load(row + o, 16)))
  c = add(c, mul(load(query + o, 32), load(row + o, 32)))
  d = add(d, mul(load(query + o, 48), load(row + o, 48)))
}

// Called once per search, not once per article:
wasm.dotAll(queryPtr, matrixPtr, scoresPtr, count, 384)`,
    },
  },
  params: [{
    id: 'articles', label: 'Number of articles', initial: 100000,
    options: [50000, 100000, 200000].map((value) => ({ value, label: `${formatNumber(value)} articles` })),
  }],
  metrics: [
    { key: 'search', label: 'Median search', unit: 'ms', better: 'lower' },
    { key: 'compute', label: `All ${QUERIES} searches`, unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
  ],
  Stage,
}
