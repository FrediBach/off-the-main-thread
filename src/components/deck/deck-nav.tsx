import { ChevronLeft, ChevronRight, Moon, Presentation, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { toggleTheme, useIsDark } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { pages, slides } from '@/slides'
import { Logo } from './logo'
import { SEGMENTS, gains, litSegments } from '@/slides/gains'

const chapters = [...new Set(pages.map((page) => page.chapter))]

interface Props {
  /** -1 is the cover. */
  index: number
  go(index: number): void
  presenting: boolean
  togglePresentation(): void
}

/** The deck as a row of level meters: a group per technology, a meter per slide. The more segments are lit, the bigger the improvement. */
export function DeckNav({ index, go, presenting, togglePresentation }: Props) {
  const dark = useIsDark()
  return (
    <header className="sticky top-0 z-20 masthead rounded-t-[9px] px-4 sm:px-6 lg:px-9">
      <div className="flex items-center gap-6 border-b py-2.5">
        <a href="#/" aria-label="Off the main thread" className="flex shrink-0 items-center gap-2.5 text-xl leading-none font-bold tracking-[-0.055em]">
          <Logo className="h-5.5" />
          <span className="hidden sm:inline lg:hidden 2xl:inline">Off the main thread</span>
        </a>
        <nav aria-label="Slides" className="hidden min-w-0 flex-1 gap-2 border-l pl-3 lg:flex xl:gap-3 xl:pl-4">
          {chapters.map((chapter) => (
            <ChapterTrack key={chapter} chapter={chapter} index={index} />
          ))}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <span className="mr-2 hidden text-sm text-muted-foreground sm:inline lg:hidden 2xl:inline">
            {index >= 0 ? `${index + 1} / ${pages.length}` : `${pages.length} slides`}
          </span>
          <Button variant="outline" size="icon" aria-label="Previous slide" disabled={index < 0} onClick={() => go(index - 1)}>
            <ChevronLeft />
          </Button>
          <Button variant="outline" size="icon" aria-label="Next slide" disabled={index === pages.length - 1} onClick={() => go(index + 1)}>
            <ChevronRight />
          </Button>
          {slides[index] && (
            <Button
              variant={presenting ? 'secondary' : 'ghost'} size="icon"
              aria-pressed={presenting} aria-label="Presentation view" title="Presentation view"
              onClick={togglePresentation}
            >
              <Presentation />
            </Button>
          )}
          <Button variant="ghost" size="icon" aria-label={dark ? 'Use light theme' : 'Use dark theme'} onClick={toggleTheme}>
            {dark ? <Sun /> : <Moon />}
          </Button>
        </div>
      </div>
    </header>
  )
}

function ChapterTrack({ chapter, index }: { chapter: string; index: number }) {
  const items = pages.map((page, i) => ({ page, i })).filter(({ page }) => page.chapter === chapter)
  const active = pages[index]?.chapter === chapter
  return (
    <div className="min-w-max" style={{ flex: items.length }}>
      <div className={cn('text-xs whitespace-nowrap', active ? 'font-semibold' : 'text-muted-foreground')}>{chapter}</div>
      <div className="mt-1 flex">
        {items.map(({ page, i }) => {
          const gain = gains[page.id]
          return (
            <Tooltip key={page.id}>
              <TooltipTrigger
                render={
                  <a
                    href={`#/${page.id}`}
                    aria-label={gain ? `${page.title}. Reference run. ${gain.metric}, ${gain.summary}. ${gain.settings}` : page.title}
                    aria-current={i === index ? 'page' : undefined}
                    className="group flex-1 pr-0.75 last:pr-0"
                  />
                }
              >
                <Meter ratio={gain?.ratio ?? null} current={i === index} />
              </TooltipTrigger>
              <TooltipContent side="bottom">
                <div>
                  <div className="font-semibold">{page.title}</div>
                  {gain && (
                    <div className="mt-0.5">
                      Reference run · {gain.metric} · {gain.summary}
                      <div>{gain.settings}</div>
                      <div className="opacity-75">{gain.detail}</div>
                    </div>
                  )}
                </div>
              </TooltipContent>
            </Tooltip>
          )
        })}
      </div>
    </div>
  )
}

/** The gain of one slide, with an orange marker below the current one. Without a measured gain, only the foot of the meter is drawn. */
function Meter({ ratio, current }: { ratio: number | null; current: boolean }) {
  const lit = ratio === null ? 0 : litSegments(ratio)
  return (
    <span className="flex h-7 flex-col-reverse gap-px">
      <span className={cn('mt-px h-0.75', current && 'bg-needle')} />
      {Array.from({ length: ratio === null ? 1 : SEGMENTS }, (_, i) => (
        <span
          key={i}
          className={cn(
            'h-0.75',
            i >= lit ? 'bg-foreground/12 group-hover:bg-foreground/25' : current ? 'bg-after' : 'bg-after/60 group-hover:bg-after',
          )}
        />
      ))}
    </span>
  )
}
