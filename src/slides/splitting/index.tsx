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
  question: 'What does a reader pay for an editor they never open?',
  problem: 'An article imports an editing tool with 10,000 route suggestions. The browser must load that module before the article’s script can run.',
  fix: 'Use a dynamic import when editing begins. This deck also loads the selected demo separately from the cover. The example opens the editor after half a second.',
  caveat: 'The first edit can take longer. These local modules measure uncompressed source bytes and real module startup without network latency. Check compressed transfers and both cold and warm navigation on the deployed site.',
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
