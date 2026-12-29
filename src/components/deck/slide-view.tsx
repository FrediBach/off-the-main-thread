import { Play } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { FrameMonitor } from '@/components/bench/frame-monitor'
import { ResultsPanel } from '@/components/bench/results-panel'
import { useBench } from '@/components/bench/use-bench'
import { Button } from '@/components/ui/button'
import { Key, ToggleKey } from '@/components/ui/key'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ToggleGroup } from '@/components/ui/toggle-group'
import { ScenarioRegistry } from '@/lib/bench/scenario-context'
import { type SlideDef, VARIANT_NAME, type VariantId } from '@/lib/bench/types'
import { MISSING_REASON, useCapability } from '@/lib/capabilities'
import { cn } from '@/lib/utils'
import { AgentPrompt } from './agent-prompt'
import { CodeBlock } from './code-block'
import { isTyping } from './keyboard'

export function SlideView({ slide, presenting, shortcut }: { slide: SlideDef; presenting: boolean; shortcut?: string }) {
  const { variant, setVariant, params, setParams, running, announcement, error, clearError, run, register } = useBench(slide, shortcut === '2' ? 'after' : 'before')
  const capability = useCapability(slide.requires)
  const afterMissing = capability !== 'available'
  const blocked = variant === 'after' && afterMissing
  const { Stage, library } = slide

  const reverse = useRef(false)
  const compare = (pairs = 1) => {
    if (afterMissing || running) return
    const order: VariantId[] = []
    for (let i = 0; i < pairs; i++) {
      if (reverse.current) order.push('after', 'before')
      else order.push('before', 'after')
      reverse.current = !reverse.current
    }
    void run(order)
  }

  const pendingComparison = useRef(shortcut === 'c')
  useEffect(() => {
    if (pendingComparison.current && capability !== 'checking') {
      pendingComparison.current = false
      compare()
    }
    const onKey = (event: KeyboardEvent) => {
      if (isTyping(event) || running) return
      if (event.key === '1') setVariant('before')
      else if (event.key === '2') setVariant('after')
      else if (event.key === 'c' && !afterMissing) compare()
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const notes = (
    <div className="max-w-[62ch] space-y-3.5 text-sm leading-normal text-muted-foreground">
      <section>
        <h2 className="font-semibold text-foreground">Trade-off</h2>
        <p>{slide.caveat}</p>
      </section>
      {library && (
        <section>
          <h2 className="font-semibold text-foreground">Don’t reinvent the wheel</h2>
          <p>
            <a className="font-medium text-foreground underline underline-offset-4" href={library.url} target="_blank" rel="noopener noreferrer">
              {library.name}
            </a>{' '}
            {library.description}
          </p>
        </section>
      )}
    </div>
  )
  const explanation = (
    <div className="max-w-[62ch] space-y-3.5 leading-normal">
      <section>
        <h2 className="font-semibold">Problem</h2>
        <p>{slide.problem}</p>
      </section>
      <section>
        <h2 className="font-semibold">Fix</h2>
        <p>{slide.fix}</p>
      </section>
    </div>
  )

  return (
    <article className={cn(columns, 'pt-5 pb-7')}>
      <div className="min-w-0 px-4 sm:px-6 lg:pr-0 lg:pl-9">
        <h1 className="text-[2rem] leading-[1.08] font-bold tracking-[-0.04em] text-balance">{slide.title}</h1>
        <p className="my-3 font-medium">{slide.question}</p>
        {presenting ? notes : explanation}
        {slide.measurement && (
          <section className="mt-3.5 max-w-[62ch] text-sm leading-normal">
            <h2 className="font-semibold">How to measure</h2>
            {slide.measurement}
          </section>
        )}
        <span className="sr-only" role="status">{announcement}</span>
      </div>

      <section aria-label="Demo" className="flex min-w-0 px-5 sm:px-7 lg:pr-10 lg:pl-1">
        <div className="display flex min-w-0 flex-1 flex-col">
          {error && <p role="alert" className="border-b px-5 py-2 text-sm text-destructive">{error}</p>}
          {/* Always the same height, so that every slide measures the same amount of visible content. */}
          <div className="h-[300px] shrink-0">
            {blocked ? (
              <p className="grid h-full place-content-center px-10 text-center text-sm text-muted-foreground">
                Select Unoptimised to run the baseline.
              </p>
            ) : (
              <ScenarioRegistry value={register}>
                <Stage variant={variant} params={params} running={running !== null} clearError={clearError} />
              </ScenarioRegistry>
            )}
          </div>
          <FrameMonitor running={running !== null} />
        </div>
      </section>

      <section aria-label="Controls" className={cn(columns, 'plate py-2.5 lg:col-span-2')}>
        <ToggleGroup
          aria-label="Version"
          className="flex-wrap gap-x-6 gap-y-2 px-4 sm:px-6 lg:pr-0 lg:pl-9"
          value={[variant]}
          disabled={running !== null}
          onValueChange={(value) => value[0] && setVariant(value[0] as VariantId)}
        >
          {(['before', 'after'] as const).map((id, i) => (
            <ToggleKey key={id} value={id} label={i + 1} title={slide.variants[id].label} aria-keyshortcuts={`${i + 1}`}>
              {VARIANT_NAME[id]}
            </ToggleKey>
          ))}
        </ToggleGroup>

        <div className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-2 px-4 sm:px-6 lg:pr-9 lg:pl-1">
          {slide.params?.map((param) => (
            <Select
              key={param.id}
              items={param.options.map((o) => ({ value: o.value, label: o.label }))}
              value={params[param.id]}
              disabled={running !== null}
              onValueChange={(value) => value !== null && setParams({ ...params, [param.id]: value })}
            >
              <SelectTrigger aria-label={param.label}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {param.options.map((option) => (
                  <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          ))}

          <div className="flex flex-wrap items-center gap-3 sm:ml-auto">
            <Key label={<Play />} disabled={running !== null || blocked} onClick={() => run([variant])}>
              Run
            </Key>
            <Key start label="C" aria-keyshortcuts="c" disabled={running !== null || afterMissing} onClick={() => compare()} className="font-semibold">
              {/* The label keeps its width, so the keys stay in place. The lit key shows which version is running. */}
              <span className="grid text-left *:[grid-area:1/1]">
                <span className={cn(running && 'invisible')}>Compare both</span>
                {running && <span>Running…</span>}
              </span>
            </Key>
            <Button
              variant="outline" size="sm" disabled={running !== null || afterMissing}
              aria-label="Compare three times in alternating order" title="Compare three times in alternating order"
              onClick={() => compare(3)}
            >3×</Button>
          </div>
        </div>
        {afterMissing && (
          <p role="status" className="px-4 text-sm sm:px-6 lg:col-span-2 lg:px-9">
            {capability === 'checking' ? 'Checking for WebGPU…' : MISSING_REASON[slide.requires!]}
          </p>
        )}
      </section>

      {/* First in reading order after the keys that fill it, on the right on wide screens. */}
      <div className={cn('min-w-0 px-5 sm:px-7', presenting ? 'lg:col-span-2 lg:px-10' : 'lg:order-1 lg:pr-10 lg:pl-1')}>
        <ResultsPanel slide={slide} params={params} presenting={presenting} />
      </div>

      {presenting ? (
        <details className="min-w-0 px-5 sm:px-7 lg:col-span-2 lg:px-10">
          <summary className="cursor-pointer font-medium">Explanation, code and agent prompt</summary>
          <div className="mt-4 grid gap-5 lg:grid-cols-2">
            {explanation}
            <CodeBlock {...slide.variants[variant]} />
            <AgentPrompt agent={slide.agent} />
          </div>
        </details>
      ) : (
        <div className="min-w-0 space-y-5 px-4 sm:px-6 lg:pr-0 lg:pl-9">
          <CodeBlock {...slide.variants[variant]} />
          {notes}
          <AgentPrompt agent={slide.agent} />
        </div>
      )}
    </article>
  )
}

/** The keys sit under what they change, so the plate repeats the columns of the page. */
const columns = 'grid gap-x-9 gap-y-4 lg:grid-cols-[minmax(340px,5fr)_minmax(0,8fr)]'
