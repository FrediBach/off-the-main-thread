import type { Chapter, SlideDef } from './bench/types'

export const SKILL_NAME = 'web-performance'

const INTRO = `---
name: ${SKILL_NAME}
description: Finds and fixes performance problems in web front ends. Use when a page freezes, stutters, scrolls or types with a delay, opens slowly or misses frames, and when writing or reviewing code that handles large lists, heavy computation, streamed data, autosave, React state, range filters, slow first uses, animations, images, canvas drawing, web workers, WebAssembly or WebGPU.
---

# Web performance

The main thread handles input, layout, painting and most JavaScript. A task over 50 ms delays all of it. Do less work first, and move work elsewhere only if that is not enough.

## How to work

1. **Measure first.** Reproduce the problem in a production build with realistic amounts of data, and record a performance trace. Note the longest frame, the time over 50 ms and the total time. If you cannot run a browser, ask for a trace, and mark every conclusion from reading code as a guess.
2. **Name the cause.** Say which work is slow and where it runs: script, layout, paint, messages between threads, or drawing. Do not change code before you can point to it.
3. **Choose the simplest fix that is enough.** Go through the chapters below in order, because later ones tend to cost more code and upkeep. Apply only the rules that match the cause you found. Ask before you add a dependency, a build step or a response header.
4. **Change one thing at a time.** Keep results and behaviour the same, including keyboard use, screen readers and reduced motion. Test the new version against the old one on the same input.
5. **Measure again.** Use the same data, device and build, and compare the median of several runs. Undo the change if the gain is within the noise.
6. **Report honestly.** Give the numbers before and after, what got worse, and what you could not measure. A page that no longer freezes is not the same as a job that finishes sooner.
`

/** When to turn to a chapter. Shown above its rules in the skill. */
const CHAPTER_HINTS: Record<Chapter, string> = {
  'Main thread': 'Start here. Less work beats work moved elsewhere.',
  'Modern CSS': 'For layout, visibility and animation that a script handles today. Check which browsers the project supports.',
  'Web Workers': 'For computation that is necessary but blocks the page. Workers cannot touch the DOM, and every message has a cost.',
  'Ahead of time': 'For waits that remain when the work itself cannot be made fast enough. It adds work, so use it only if the result is used often or the next step is likely, and only for work without side effects.',
  WebAssembly: 'For long loops over numbers that stay too slow in well-written JavaScript.',
  WebGPU: 'For very large amounts of parallel work or drawing. It takes the most code, and some devices do not have it.',
}

/** Combines the prompts of all slides into one SKILL.md. */
export function buildSkill(slides: Pick<SlideDef, 'chapter' | 'agent'>[]): string {
  const chapters = [...new Set(slides.map((slide) => slide.chapter))].map((chapter) => {
    const rules = slides
      .filter((slide) => slide.chapter === chapter)
      .map(({ agent }) => `### ${agent.title}\n\n${agent.prompt}\n`)
    return [`## ${chapter}\n\n${CHAPTER_HINTS[chapter]}\n`, ...rules].join('\n')
  })
  return [INTRO, ...chapters].join('\n')
}
