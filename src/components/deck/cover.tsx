import { ArrowRight, FileDown } from 'lucide-react'
import { FrameMonitor } from '@/components/bench/frame-monitor'
import { Key } from '@/components/ui/key'
import { block } from '@/lib/busy'
import { chapters, skillPage, slides } from '@/slides'

const columns = 'grid gap-x-9 gap-y-6 px-4 sm:px-6 lg:grid-cols-[minmax(340px,5fr)_minmax(0,8fr)] lg:px-9'

const route = [
  ['algorithm-first', 'Reduce work'],
  ['yielding', 'Keep input responsive'],
  ['csv-import', 'Read the graphs'],
  ['streamed-rows', 'Show rows sooner'],
  ['prepare-on-intent', 'Work ahead'],
].map(([id, text]) => ({ id, text, number: slides.findIndex((s) => s.id === id) + 1 }))

export function Cover() {
  return (
    <article className="pt-7 pb-8">
      <div className={columns}>
        <div>
          <h1 className="-ml-[0.04em] text-[clamp(3.25rem,6.6vw,6.75rem)] leading-[0.86] font-bold tracking-[-0.055em]">
            Off the main thread
          </h1>
          <p className="mt-7 max-w-[46ch] text-lg leading-normal">
            When JavaScript keeps the main thread busy, your typing and visual updates can fall behind. Try it below.
          </p>
        </div>
        <section aria-labelledby="try" className="flex min-h-96 flex-col px-1">
          <h2 id="try" className="font-semibold">Feel a blocked thread</h2>
          <p className="mb-3.5 text-muted-foreground">
            Type in the field, then block the thread while you keep typing. Your letters arrive late, all at once.
          </p>
          <div className="display flex flex-1 flex-col"><FrameMonitor large /></div>
        </section>
      </div>

      <div className={`plate mt-7 items-center py-3.5 ${columns}`}>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <Key start label={<ArrowRight />} className="font-semibold" nativeButton={false} render={<a href={`#/${slides[0].id}`} />}>
            First slide
          </Key>
          <Key label={<FileDown />} nativeButton={false} render={<a href={`#/${skillPage.id}`} />}>
            Skill for your agent
          </Key>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <input aria-label="Type here" placeholder="Type here" className="field h-11 min-w-44 flex-1 px-3.5" />
          <div role="group" aria-label="Block the thread" className="flex flex-wrap items-center gap-2 text-sm">
            <span className="mr-1">Block for</span>
            {[100, 500, 1500].map((ms) => (
              <Key
                key={ms}
                label={ms}
                aria-label={`Block for ${ms.toLocaleString('en')} ms`}
                // Keep focus in the text field, so typing continues.
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => setTimeout(() => block(ms), 400)}
              />
            ))}
            <span>ms</span>
          </div>
        </div>
      </div>

      <section className={`mt-7 text-sm ${columns}`}>
        <div>
          <h2 className="font-semibold">Short route</h2>
          <p className="mt-1 leading-relaxed">
            {route.map(({ id, text, number }) => (
              <span key={id}><a className="underline" href={`#/${id}`}>{number} · {text}</a> →{' '}</span>
            ))}
            <a className="underline" href={`#/${skillPage.id}`}>{slides.length + 1} · Get the skill</a>
          </p>
        </div>
        <div>
          <h2 className="font-semibold">Reading the meters</h2>
          <p className="mt-1 leading-relaxed">
            <a className="underline" href="#/algorithm-first">Try recording a trace on slide 1</a> to see where the time goes.{' '}
            The top meters show reference medians at default settings. Hover or focus a meter for its reference environment. Each step on the logarithmic scale
            means roughly 3× more improvement in the first metric. All six light at 1,000×. Your results appear under
            “This device”. Use the presentation button on a slide to focus on its primary result.
          </p>
        </div>
      </section>

      <div className="mt-7 grid gap-x-9 gap-y-9 px-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-3 lg:px-9">
        {chapters.map((chapter) => (
          <section key={chapter}>
            <h2 className="border-b border-ring pb-2 font-semibold">{chapter}</h2>
            <ol>
              {slides.map((slide, i) => slide.chapter === chapter && (
                <li key={slide.id}>
                  <a href={`#/${slide.id}`} className="flex gap-3 border-b py-2 leading-snug underline-offset-4 hover:underline">
                    <span className="w-5 shrink-0 pt-0.5 text-xs leading-snug text-muted-foreground">{i + 1}</span>
                    {slide.title}
                  </a>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>

      <p className="mt-8 px-4 text-sm text-muted-foreground sm:px-6 lg:px-9">
        Keys: ← → change slide, 1 and 2 switch version, C compares both, Home returns here.
      </p>
    </article>
  )
}
