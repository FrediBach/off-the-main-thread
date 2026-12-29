import { createRandom } from '@/lib/random'

const PEOPLE = ['Anna', 'Marco', 'Elena', 'Jonas', 'Sophie', 'Luca', 'Miriam', 'Peter']
const SENTENCES = [
  'We tried this last year and it held up well.',
  'I would start with the smaller version and see how people use it.',
  'Has anyone checked how this behaves on older phones?',
  'The numbers in the second table do not match the summary, could you have a look?',
  'Agreed.',
  'My team needs about two weeks for that, as long as the texts are ready.',
  'That was my first thought too, but the support team had good arguments against it.',
  'Can we move the decision to next week?',
]

/** Comments per block. Skipping whole blocks leaves the browser far fewer boxes to track than skipping single comments. */
const BLOCK = 20

/** Comments of very different length, so nobody can know their height in advance. */
export function discussionHtml(count: number): string {
  const random = createRandom(count)
  let html = ''
  for (let i = 0; i < count; i++) {
    const length = 1 + Math.floor(random() ** 2 * 8)
    const first = Math.floor(random() * SENTENCES.length)
    const text = Array.from({ length }, (_, k) => SENTENCES[(first + k) % SENTENCES.length]).join(' ')
    if (i % BLOCK === 0) html += i === 0 ? '<section>' : '</section><section>'
    html += `<article><h3>${PEOPLE[Math.floor(random() * PEOPLE.length)]}, comment ${i + 1}</h3><p>${text}</p></article>`
  }
  return `${html}</section>`
}

/** Hides blocks that are off screen. It has to lay out every comment once, to learn how much space each block needs. */
export function hideOffscreen(view: HTMLElement): IntersectionObserver {
  const blocks = [...view.children] as HTMLElement[]
  const heights = blocks.map((block) => block.offsetHeight)
  const setHidden = (block: Element, hidden: boolean) => {
    for (const child of block.children as Iterable<HTMLElement>) child.hidden = hidden
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) setHidden(entry.target, !entry.isIntersecting)
    },
    { root: view, rootMargin: '300px' },
  )
  blocks.forEach((block, i) => {
    block.style.height = `${heights[i]}px`
    setHidden(block, true)
    observer.observe(block)
  })
  return observer
}
