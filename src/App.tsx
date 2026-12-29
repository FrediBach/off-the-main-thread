import { useEffect, useState, useSyncExternalStore } from 'react'
import { Cover } from '@/components/deck/cover'
import { DeckNav } from '@/components/deck/deck-nav'
import { isTyping } from '@/components/deck/keyboard'
import { SkillView } from '@/components/deck/skill-view'
import { SlideView } from '@/components/deck/slide-view'
import { TooltipProvider } from '@/components/ui/tooltip'
import { pages, skillPage, slides } from '@/slides'

const subscribe = (listener: () => void) => {
  window.addEventListener('hashchange', listener)
  return () => window.removeEventListener('hashchange', listener)
}

const currentIndex = () => pages.findIndex((page) => `#/${page.id}` === location.hash)

function go(index: number) {
  if (index >= pages.length || index < -1) return
  location.hash = index < 0 ? '/' : `/${pages[index].id}`
}

export function App() {
  const [presenting, setPresenting] = useState(false)
  const index = useSyncExternalStore(subscribe, currentIndex)
  const page = pages[index]
  const slide = slides[index]

  useEffect(() => {
    window.scrollTo(0, 0)
    document.title = page ? `${page.title} · Off the main thread` : 'Off the main thread'
  }, [page])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isTyping(event)) return
      if (event.key === 'ArrowRight' || event.key === 'PageDown') go(index + 1)
      else if (event.key === 'ArrowLeft' || event.key === 'PageUp') go(index - 1)
      else if (event.key === 'Home') go(-1)
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [index])

  return (
    <TooltipProvider>
      <div className="p-2 pb-6 sm:p-4 sm:pb-8">
        <div className="housing mx-auto max-w-[1680px]">
          <a
            href="#content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-30 focus:bg-card focus:p-3"
            onClick={(event) => {
              event.preventDefault()
              document.getElementById('content')?.focus()
            }}
          >
            Skip slide navigation
          </a>
          <DeckNav index={index} go={go} presenting={presenting} togglePresentation={() => setPresenting(!presenting)} />
          <div className="sr-only" aria-live="polite" aria-atomic="true">
            {page ? `Slide ${index + 1} of ${pages.length}. ${page.title}` : 'Off the main thread overview'}
          </div>
          <main id="content" tabIndex={-1} className="scroll-mt-24 outline-none">{slide ? <SlideView key={slide.id} slide={slide} presenting={presenting} /> : page === skillPage ? <SkillView /> : <Cover />}</main>
          <footer className="mx-4 border-t py-4 text-xs text-muted-foreground sm:mx-6 lg:mx-9">© 2026 by Fredi Bach for Unic</footer>
        </div>
      </div>
    </TooltipProvider>
  )
}
