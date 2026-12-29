import { useEffect, useSyncExternalStore } from 'react'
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
          <DeckNav index={index} go={go} />
          <main>{slide ? <SlideView key={slide.id} slide={slide} /> : page === skillPage ? <SkillView /> : <Cover />}</main>
          <footer className="mx-4 border-t py-4 text-xs text-muted-foreground sm:mx-6 lg:mx-9">© 2026 by Fredi Bach for Unic</footer>
        </div>
      </div>
    </TooltipProvider>
  )
}
