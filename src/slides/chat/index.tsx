import { type ReactNode, memo, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { highlight } from 'sugar-high'
import { nextFrame, nextPaint } from '@/lib/bench/frames'
import { sleep } from '@/lib/bench/run'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'
import { createAnswer, parseBlock, splitBlocks } from './markdown'

const TOKENS = 600
const TOKEN_LENGTH = 4
const TOKENS_PER_SECOND = 200

const inline = (text: string): ReactNode[] =>
  text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={i}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) return <code key={i} className="font-mono text-[0.9em]">{part.slice(1, -1)}</code>
    return part
  })

function MarkdownBlock({ source }: { source: string }) {
  const block = parseBlock(source.trim())
  if (block.kind === 'heading') return <h3 className="mt-4 font-semibold">{inline(block.text)}</h3>
  if (block.kind === 'list') return <ul className="mt-2 list-disc pl-5">{block.items.map((item, i) => <li key={i}>{inline(item)}</li>)}</ul>
  if (block.kind === 'code') {
    return (
      <pre className="code mt-2 overflow-x-auto rounded-sm bg-muted px-3 py-2 font-mono text-xs leading-relaxed">
        <code dangerouslySetInnerHTML={{ __html: highlight(block.text) }} />
      </pre>
    )
  }
  return <p className="mt-2">{inline(block.text)}</p>
}

const FinishedBlock = memo(MarkdownBlock)

interface Answer {
  finished: string[]
  open: string
}

/** Unoptimised: starts from the full text each time. */
function WholeAnswer({ text }: { text: string }) {
  const { finished, open } = splitBlocks(text)
  return [...finished, open].map((source, i) => <MarkdownBlock key={i} source={source} />)
}

/** Optimised: finished blocks keep their props, so React skips them. */
function BlockAnswer({ finished, open }: Answer) {
  return (
    <>
      {finished.map((source, i) => <FinishedBlock key={i} source={source} />)}
      <MarkdownBlock source={open} />
    </>
  )
}

/** Reports when rendering everything inside began. The effect runs after React has updated the DOM. */
function Timed({ onRendered, children }: { onRendered: (start: number) => void; children: ReactNode }) {
  const start = performance.now()
  useLayoutEffect(() => onRendered(start))
  return children
}

function Stage({ variant, params }: StageProps) {
  const full = useMemo(() => createAnswer(params.length + TOKENS * TOKEN_LENGTH), [params.length])
  const soFar = full.slice(0, params.length)
  const [text, setText] = useState(soFar)
  const [answer, setAnswer] = useState<Answer>(() => splitBlocks(soFar))
  const [shownLength, setShownLength] = useState(params.length)
  const onRendered = useRef<(start: number) => void>(() => {})

  if (shownLength !== params.length) {
    setShownLength(params.length)
    setText(soFar)
    setAnswer(splitBlocks(soFar))
  }

  useScenario(async (ctx) => {
    const isBefore = ctx.variant === 'before'
    let text = soFar
    let answer = splitBlocks(soFar)
    setText(text)
    setAnswer(answer)
    await ctx.begin()

    let work = 0
    let parsed = 0
    const spend = (start: number, label: string) => {
      const end = performance.now()
      work += end - start
      ctx.span('Main', start, end, label)
    }
    onRendered.current = (start) => {
      if (isBefore) parsed += text.length
      spend(start, isBefore ? 'rendering the whole answer' : 'rendering the open block')
    }

    let buffer = ''
    let frame: Promise<void> | null = null
    const flush = () => {
      frame = null
      const start = performance.now()
      const fresh = answer.open + buffer
      const next = splitBlocks(fresh)
      buffer = ''
      parsed += fresh.length
      answer = { finished: answer.finished.concat(next.finished), open: next.open }
      setAnswer(answer)
      spend(start, 'parsing the open block')
    }
    const onToken = (token: string) => {
      if (isBefore) {
        text += token
        setText(text)
      } else {
        buffer += token
        frame ??= nextFrame().then(flush)
      }
    }

    try {
      const start = performance.now()
      for (let sent = 0; sent < TOKENS; ) {
        // Tokens arrive at the pace of the model. If the page falls behind, several are waiting.
        await sleep(Math.max(0, start + (sent * 1000) / TOKENS_PER_SECOND - performance.now()), ctx.signal)
        const due = Math.min(TOKENS, Math.floor(((performance.now() - start) * TOKENS_PER_SECOND) / 1000) + 1)
        for (; sent < due; sent++) {
          const at = soFar.length + sent * TOKEN_LENGTH
          onToken(full.slice(at, at + TOKEN_LENGTH))
        }
      }
      await frame
      await nextPaint()
      await ctx.end()
    } finally {
      onRendered.current = () => {}
    }
    return { work, parsed }
  })

  return (
    <div className="flex h-full flex-col text-sm">
      <div className="flex justify-between border-b px-4 py-2">
        <span>Coding assistant</span>
        <span className="text-muted-foreground">{TOKENS_PER_SECOND} tokens per second</span>
      </div>
      {/* The reversed column keeps the view at the end of the answer without a script. */}
      <div tabIndex={0} aria-label="Answer" className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto px-4 contain-strict">
        <div className="pb-4 leading-relaxed">
          <Timed onRendered={(start) => onRendered.current(start)}>
            {variant === 'before' ? <WholeAnswer text={text} /> : <BlockAnswer {...answer} />}
          </Timed>
        </div>
      </div>
    </div>
  )
}

export const chatSlide: SlideDef = {
  id: 'streaming-answer',
  chapter: 'Main thread',
  title: 'A chat answer gets slower the longer it gets',
  question: 'How much text gets parsed again as the answer grows?',
  problem: 'An assistant streams its answer as Markdown. With each token, the app parses the whole text so far, highlights every code block and renders all of it again. The longer the answer, the more each new word costs, so the total grows with the square of its length.',
  fix: 'Collect the tokens and update once per frame. Cut the text into blocks: a paragraph or code block that is finished will not change, so keep it. Only the last, still open block is parsed and rendered again.',
  caveat: 'Some Markdown reaches back: a link definition or footnote at the end can change a paragraph further up. If you support those, parse the whole answer once more when it is complete. For short answers, updating once per frame is enough.',
  agent: {
    title: 'Render streamed text in blocks',
    prompt: 'If text arrives in small pieces, as from a language model, do not parse and render all of it for each piece. Collect the pieces and update at most once per `requestAnimationFrame`. Split the text into finished blocks and one open block, memoise the finished ones and parse only the open one. Take care with code fences, which may contain blank lines, and with chunks that end in the middle of a line. Once the stream ends, parse everything a last time if links or footnotes can refer back. Test that the result equals a full parse.',
  },
  variants: {
    before: {
      label: 'parse everything per token',
      file: 'answer.tsx',
      code: `
function Answer({ stream }) {
  const [text, setText] = useState('')

  useEffect(() => stream.subscribe((token) => {
    setText((text) => text + token)
  }), [stream])

  return <Markdown source={text} />
}`,
    },
    after: {
      label: 'only the open block, per frame',
      file: 'answer.tsx',
      code: `
const Block = memo(Markdown)

let buffer = ''
let frame = 0

function onToken(token) {
  buffer += token
  frame ||= requestAnimationFrame(flush)
}

function flush() {
  const next = splitBlocks(answer.open + buffer)
  buffer = ''
  frame = 0
  answer = {
    finished: [...answer.finished, ...next.finished],
    open: next.open,
  }
  render(answer)
}

<>
  {finished.map((source, i) => <Block key={i} source={source} />)}
  <Markdown source={open} />
</>`,
    },
  },
  params: [{
    id: 'length', label: 'Length of the answer so far', initial: 40000,
    options: [4000, 40000, 100000].map((value) => ({ value, label: `${formatNumber(value)} characters so far` })),
  }],
  metrics: [
    { key: 'work', label: 'Parse and render', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'parsed', label: 'Characters parsed', unit: '', better: 'lower' },
  ],
  Stage,
}
