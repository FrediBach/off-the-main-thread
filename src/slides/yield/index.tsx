import { useEffect, useRef, useState } from 'react'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'
import { createRandom } from '@/lib/random'
import { afterNextPaint } from '@/lib/yield'

const TERM = 'delivery'
const SENTENCES = 5
const SLICE = 10
/** Messages per block that the browser can skip while it is off screen. */
const GROUP = 50
const OPENERS = ['Thanks, the', 'Our supplier says the', 'Could you confirm the', 'We had to move the', 'Good news, the']
const SUBJECTS = ['delivery', 'final délivery', 'second delivery', 'delivery slot', 'express delivery']
const ENDINGS = ['is planned for Tuesday.', 'needs a signature.', 'left the warehouse an hour ago.', 'can go to the side entrance.', 'costs nothing extra.']

function buildTranscript(container: HTMLElement, count: number) {
  const random = createRandom(count)
  const pick = (list: string[]) => list[Math.floor(random() * list.length)]
  const sentence = () => `${pick(OPENERS)} ${pick(SUBJECTS)} ${pick(ENDINGS)}`
  const message = () => `<p>${Array.from({ length: SENTENCES }, sentence).join(' ')}</p>`
  const group = () => `<div>${Array.from({ length: GROUP }, message).join('')}</div>`
  container.innerHTML = Array.from({ length: count / GROUP }, group).join('')
}

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Wraps every match in a <mark>, ignoring case and accents. Returns the number of matches. */
function highlight(line: HTMLElement): number {
  const text = line.textContent
  const haystack = fold(text)
  const parts: (string | HTMLElement)[] = []
  let from = 0
  let count = 0
  for (let at = haystack.indexOf(TERM); at !== -1; at = haystack.indexOf(TERM, from)) {
    const mark = document.createElement('mark')
    mark.textContent = text.slice(at, at + TERM.length)
    parts.push(text.slice(from, at), mark)
    from = at + TERM.length
    count++
  }
  if (count > 0) line.replaceChildren(...parts, text.slice(from))
  return count
}

function Stage({ variant, params }: StageProps) {
  const listRef = useRef<HTMLDivElement>(null)
  const [matches, setMatches] = useState<number | null>(null)

  useEffect(() => {
    buildTranscript(listRef.current!, params.lines)
  }, [params.lines])

  useScenario(async (ctx) => {
    const list = listRef.current!
    buildTranscript(list, ctx.params.lines)
    setMatches(null)
    const lines = [...list.querySelectorAll('p')]
    await ctx.begin()

    let found = 0
    let sliceStart = performance.now()
    for (const line of lines) {
      if (ctx.variant === 'after' && performance.now() - sliceStart > SLICE) {
        ctx.span('Main', sliceStart, performance.now(), 'highlighting')
        await afterNextPaint()
        ctx.signal.throwIfAborted()
        sliceStart = performance.now()
      }
      found += highlight(line)
    }
    ctx.span('Main', sliceStart, performance.now(), 'highlighting')
    setMatches(found)
  })

  return (
    <div className="flex h-full flex-col">
      <div className="flex justify-between border-b px-4 py-2 text-sm">
        <span>Find “{TERM}” in {formatNumber(params.lines)} chat messages</span>
        <span className="text-muted-foreground">{matches === null ? (variant === 'before' ? 'One pass' : '10 ms slices') : `${formatNumber(matches)} matches`}</span>
      </div>
      <div
        ref={listRef}
        tabIndex={0}
        aria-label="Chat transcript"
        className="min-h-0 flex-1 contain-strict overflow-y-auto px-4 py-2 text-sm [&_mark]:rounded-xs [&_mark]:bg-heat-low [&_mark]:text-foreground [&_p]:py-1.5 [&>div]:[contain-intrinsic-size:auto_2600px] [&>div]:[content-visibility:auto]"
      />
    </div>
  )
}

export const yieldSlide: SlideDef = {
  id: 'yielding',
  chapter: 'Main thread',
  title: 'Highlighting search matches freezes the page',
  question: 'Can you select text while the matches appear? What happens to completion time?',
  problem: 'A support tool marks every match in a long chat transcript. The loop touches thousands of DOM nodes in one task, and until it ends the browser cannot scroll, react to clicks or paint. Workers have no access to the DOM, so this code has to stay where it is.',
  fix: 'Cut the loop into slices of about 10 ms. After each one, wait for the next animation frame, then call scheduler.yield(). The browser handles input and paints, and your loop resumes ahead of other queued tasks.',
  caveat: 'The whole job may take longer, and users can see it half finished. scheduler.yield() alone finishes sooner and lets clicks through, but Chrome may then run many slices before it paints again.',
  agent: {
    title: 'Slice long DOM work',
    prompt: 'When a loop over many DOM nodes runs for more than 50 ms and cannot move to a worker, make it async and cut it into slices of about 10 ms. Between slices, await `requestAnimationFrame` and then `scheduler.yield()`, with a `setTimeout` fallback for browsers without it. Make the job cancellable, so that a new one never runs alongside an old one, and handle the half-finished state in the interface. Report whether total time increased, decreased or stayed similar.',
  },
  variants: {
    before: {
      label: 'one long task',
      file: 'highlight.ts',
      code: `
function highlightAll(lines: HTMLElement[]) {
  for (const line of lines) {
    highlight(line)
  }
}`,
    },
    after: {
      label: 'one slice per frame',
      file: 'highlight.ts',
      code: `
async function highlightAll(lines: HTMLElement[]) {
  let sliceStart = performance.now()

  for (const line of lines) {
    if (performance.now() - sliceStart > 10) {
      await new Promise(requestAnimationFrame)
      await scheduler.yield() // Continue after the paint.
      sliceStart = performance.now()
    }
    highlight(line)
  }
}`,
    },
  },
  params: [{
    id: 'lines', label: 'Transcript length', initial: 20000,
    options: [5000, 20000, 40000].map((value) => ({ value, label: `${formatNumber(value)} messages` })),
  }],
  metrics: [
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'blocked', label: 'Excess frame time over 50 ms', unit: 'ms', better: 'lower' },
    { key: 'total', label: 'Time to finish', unit: 'ms', better: 'lower' },
  ],
  Stage,
}
