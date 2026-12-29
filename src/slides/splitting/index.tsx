import { meta } from './meta'
import type { SlideDef } from '@/lib/bench/types'
import { nextPaint } from '@/lib/bench/frames'
import { sleep } from '@/lib/bench/run'
import { DocumentDemo } from '../document-demo'

function Stage() {
  return <DocumentDemo title="Travel guide · optional editor" experiment={async (ctx, navigate) => {
    // Stand-in for a bundled autocomplete dictionary. Generate it outside the timed run.
    const routes = Array.from({ length: 10000 }, (_, i) => 'IC ' + i + ' to Bern')
    const editor = new Blob([`
      const routes = ${JSON.stringify(routes)}
      export function edit() {
        document.querySelector("aside").textContent = "Editing · " + routes.length + " route suggestions"
        document.querySelector("p").contentEditable = "true"
      }
    `], { type: 'text/javascript' })
    const url = URL.createObjectURL(editor)
    const eager = ctx.variant === 'before'
    const entry = new Blob([eager ? `import { edit } from "${url}"; window.edit = edit`
      : `window.edit = async () => (await import("${url}")).edit()`, `
      document.querySelector("aside").textContent = "Reading · article ready"
    `], { type: 'text/javascript' })
    const script = URL.createObjectURL(entry)
    try {
      await ctx.begin()
      const win = await navigate(`
        <h1>One day in Bern</h1>
        <aside>Starting…</aside>
        <p>Take an early train from Zürich. Start at the clock tower and follow the arcades down to the river.</p>
        <script type="module" src="${script}"></script>`)
      await nextPaint()
      const opening = win.performance.now()
      const initial = (entry.size + (eager ? editor.size : 0)) / 1000
      ctx.mark('Screen', performance.now(), 'article ready')
      await sleep(500, ctx.signal)
      const click = performance.now()
      await (win as typeof win & { edit(): Promise<void> }).edit()
      await nextPaint()
      const firstUse = performance.now() - click
      ctx.span('Main', click, performance.now(), 'opening editor')
      return { opening, firstUse, initial }
    } finally {
      URL.revokeObjectURL(script)
      URL.revokeObjectURL(url)
    }
  }} />
}

export const splittingSlide: SlideDef = {
  ...meta,
  question: 'How much does the editor delay readers who never open it?',
  problem: 'An article imports an editor with 10,000 route suggestions. The browser must load the entire module before it can run the article’s script.',
  fix: 'When someone starts editing, load the editor with a dynamic import. This example opens it after half a second. This deck uses the same technique to load each demo separately from the cover.',
  caveat: 'The first edit can take longer. This demo measures uncompressed source bytes and the time to start local modules without network delays. On the live site, measure compressed transfers. Try opening the page with an empty cache and again with a warm cache.',
  variants: {
    before: {
      label: 'static import', file: 'article.ts',
      code: `
import { edit } from './editor'
showArticle()
button.onclick = edit`,
    },
    after: {
      label: 'import on first edit', file: 'article.ts',
      code: `
showArticle()
button.onclick = async () => {
  try {
    const { edit } = await import('./editor')
    edit()
  } catch {
    showRetry()
  }
}`,
    },
  },
  Stage,
}
