import { type ReactNode, type RefObject, memo, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { median, nextPaint } from '@/lib/bench/frames'
import { sleep } from '@/lib/bench/run'
import { useScenario } from '@/lib/bench/scenario-context'
import type { ScenarioContext, SlideDef, StageProps } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'
import { type DayKind, type Person, createCalendar, createPeople, filterPeople } from './people'

const TYPED = 'anna ke'
const KEY_INTERVAL = 150

let renders = 0

function PersonRow({ person }: { person: Person }) {
  renders++
  return (
    <li className="grid h-9 grid-cols-[1.75rem_2fr_1fr_1fr] items-center gap-2 border-b">
      <span className="grid size-6 place-content-center rounded-full bg-heat-low text-[10px] text-foreground">
        {person.name.split(' ').map((part) => part[0]).join('')}
      </span>
      <span className="truncate">{person.name}</span>
      <span className="truncate text-muted-foreground">{person.team}</span>
      <span className="truncate text-muted-foreground">{person.city}</span>
    </li>
  )
}

interface ListProps {
  people: Person[]
  filter: string
  onListed: (filter: string, start: number) => void
}

function PeopleList({ people, filter, onListed }: ListProps) {
  const start = performance.now()
  renders++
  const found = filterPeople(people, filter)
  useLayoutEffect(() => onListed(filter, start))
  return (
    <ul className="min-h-0 flex-1 overflow-y-auto contain-strict" tabIndex={0} aria-label="People">
      {found.map((person) => <PersonRow key={person.id} person={person} />)}
    </ul>
  )
}

const MemoPeopleList = memo(PeopleList)

const DAY_COLOUR: Record<DayKind, string> = { work: 'bg-muted', weekend: 'bg-transparent', holiday: 'bg-ring' }

function Day({ kind }: { kind: DayKind }) {
  renders++
  return <span className={`rounded-[1px] ${DAY_COLOUR[kind]}`} />
}

/** Does not depend on the filter. */
function Calendar({ people, calendar }: { people: Person[]; calendar: DayKind[][] }) {
  renders++
  return (
    <div className="overflow-y-auto contain-strict" tabIndex={0} aria-label="Holiday calendar">
      {people.map((person, i) => (
        <div key={person.id} className="grid h-6 grid-cols-[6rem_1fr] items-center gap-2 text-xs [contain-intrinsic-size:auto_1.5rem] [content-visibility:auto]">
          <span className="truncate text-muted-foreground">{person.name}</span>
          <div className="grid h-4 grid-flow-col auto-cols-fr gap-px">
            {calendar[i].map((kind, day) => <Day key={day} kind={kind} />)}
          </div>
        </div>
      ))}
    </div>
  )
}

function SearchField({ value, onChange, readOnly }: { value: string; onChange: (text: string, at: number) => void; readOnly: boolean }) {
  renders++
  return (
    <input
      type="search"
      aria-label="Filter people by name"
      placeholder="Filter by name"
      value={value}
      readOnly={readOnly}
      onChange={(event) => onChange(event.target.value, event.timeStamp)}
      className="mb-2 h-9 w-full shrink-0 field px-3 text-base -outline-offset-1!"
    />
  )
}

interface PageProps {
  people: Person[]
  calendar: DayKind[][]
  running: boolean
  onListed: ListProps['onListed']
  /** Lets the scripted run change the text, wherever its state lives. */
  setter: RefObject<((text: string) => void) | null>
  onType: (text: string, at: number) => void
}

const Layout = ({ children }: { children: ReactNode }) => (
  <div className="grid min-h-0 flex-1 grid-cols-2 gap-5">{children}</div>
)

/** Unoptimised: the text is state of the page, so the page renders for each letter. */
function PageWithState({ people, calendar, running, onListed, setter, onType }: PageProps) {
  renders++
  const [text, setText] = useState('')
  useEffect(() => {
    setter.current = setText
  }, [setter])
  return (
    <Layout>
      <div className="flex min-h-0 flex-col">
        <SearchField value={text} onChange={onType} readOnly={running} />
        <PeopleList people={people} filter={text} onListed={onListed} />
      </div>
      <Calendar people={people} calendar={calendar} />
    </Layout>
  )
}

/** Optimised: the text lives next to the field, and the list may lag behind it. */
function PeopleSearch({ people, running, onListed, setter, onType }: PageProps) {
  renders++
  const [text, setText] = useState('')
  const filter = useDeferredValue(text)
  useEffect(() => {
    setter.current = setText
  }, [setter])
  return (
    <div className="flex min-h-0 flex-col">
      <SearchField value={text} onChange={onType} readOnly={running} />
      <MemoPeopleList people={people} filter={filter} onListed={onListed} />
    </div>
  )
}

function PageWithoutState(props: PageProps) {
  renders++
  return (
    <Layout>
      <PeopleSearch {...props} />
      <Calendar people={props.people} calendar={props.calendar} />
    </Layout>
  )
}

const Pages = { before: memo(PageWithState), after: memo(PageWithoutState) }

function Stage({ variant, params, running }: StageProps) {
  const people = useMemo(() => createPeople(params.people), [params.people])
  const calendar = useMemo(() => createCalendar(people), [people])
  const setter = useRef<((text: string) => void) | null>(null)
  const listed = useRef<string | null>(null)
  const recording = useRef<ScenarioContext | null>(null)
  const work = useRef<number[]>([])
  const delayRef = useRef<HTMLSpanElement>(null)
  const Page = Pages[variant]

  // Stable, so that only the text makes anything render.
  const onListed = useRef((filter: string, start: number) => {
    listed.current = filter
    if (recording.current?.variant === 'after') recording.current.span('Main', start, performance.now(), 'rendering the list in slices')
  }).current

  /** Handles one keystroke. Resolves to the time until the letter was on screen. */
  const type = useRef(async (text: string, pressedAt: number) => {
    const start = performance.now()
    flushSync(() => setter.current!(text))
    work.current.push(performance.now() - start)
    recording.current?.span('Main', start, performance.now(), recording.current.variant === 'before' ? 'rendering the page' : 'rendering the field')
    await nextPaint()
    const took = performance.now() - pressedAt
    // Written directly, because state here would render the page and distort the count.
    delayRef.current!.textContent = `Key to screen ${formatNumber(Math.round(took))} ms`
    return took
  }).current

  useScenario(async (ctx) => {
    setter.current!('')
    await ctx.begin()
    renders = 0
    work.current = []
    recording.current = ctx
    try {
      const start = performance.now()
      const delays: Promise<number>[] = []
      for (let i = 0; i < TYPED.length; i++) {
        const pressedAt = start + i * KEY_INTERVAL
        await sleep(Math.max(0, pressedAt - performance.now()), ctx.signal)
        delays.push(type(TYPED.slice(0, i + 1), pressedAt))
      }
      const lastKey = start + (TYPED.length - 1) * KEY_INTERVAL
      const all = await Promise.all(delays)
      while (listed.current !== TYPED) await nextPaint()
      await nextPaint()
      const settle = performance.now() - lastKey
      await ctx.end()
      return { work: median(work.current), worstKey: Math.max(...all), settle, renders }
    } finally {
      recording.current = null
    }
  })

  return (
    <div className="flex h-full flex-col px-4 py-3 text-sm">
      <div className="mb-2 flex justify-between">
        <span>{formatNumber(params.people)} people, and a holiday calendar that ignores the filter</span>
        <span ref={delayRef} className="text-muted-foreground" />
      </div>
      <Page people={people} calendar={calendar} running={running} onListed={onListed} setter={setter} onType={type} />
    </div>
  )
}

export const filterSlide: SlideDef = {
  id: 'state-placement',
  chapter: 'Main thread',
  title: 'Typing in a filter renders the whole page again',
  question: 'Which parts of the page need to render for each key?',
  problem: 'A staff directory keeps the filter text in the state of its page component. When state changes, React renders that component and everything below it. So each letter also renders the list and the holiday calendar of all staff, which has nothing to do with the filter. The letter appears only when all of that is done.',
  fix: 'Move the state down into a component that holds just the field and the list, so the calendar is left alone. Pass the text to the list through useDeferredValue and memoise the list. React then shows the letter first and renders the list in slices that the next key can interrupt.',
  caveat: 'The list can lag a moment behind the field. useDeferredValue has no effect without memo, as the list would render right away anyway. The React Compiler can add the memoisation for you, but state in the right place needs none. If the list itself is very long, render fewer rows first.',
  agent: {
    title: 'Keep state close to where it is used',
    prompt: 'If typing or toggling is slow in a React app, record which components render, using the React DevTools profiler. Move state down to the smallest component that needs it, or pass the unaffected parts in as `children`, before you add `memo`. If an expensive part does depend on the value, give it the result of `useDeferredValue` and wrap it in `memo`, as deferring has no effect otherwise. Check whether the React Compiler is on, because it already memoises. Compare the number of renders and the time from key press to paint.',
  },
  variants: {
    before: {
      label: 'state in the page',
      file: 'staff-page.tsx',
      code: `
function StaffPage({ people }) {
  const [text, setText] = useState('')

  return (
    <>
      <SearchField value={text} onChange={setText} />
      <PeopleList people={people} filter={text} />
      <HolidayCalendar people={people} />
    </>
  )
}`,
    },
    after: {
      label: 'state moved down, list deferred',
      file: 'staff-page.tsx',
      code: `
function StaffPage({ people }) {
  return (
    <>
      <PeopleSearch people={people} />
      <HolidayCalendar people={people} />
    </>
  )
}

const PeopleList = memo(List)

function PeopleSearch({ people }) {
  const [text, setText] = useState('')
  const filter = useDeferredValue(text)

  return (
    <>
      <SearchField value={text} onChange={setText} />
      <PeopleList people={people} filter={filter} />
    </>
  )
}`,
    },
  },
  params: [{
    id: 'people', label: 'Number of people', initial: 1000,
    options: [250, 1000, 3000].map((value) => ({ value, label: `${formatNumber(value)} people` })),
  }],
  metrics: [
    { key: 'work', label: 'Rendering before the letter', unit: 'ms', better: 'lower' },
    { key: 'worstKey', label: 'Slowest key to screen', unit: 'ms', better: 'lower' },
    { key: 'settle', label: 'Last key to final list', unit: 'ms', better: 'lower' },
    { key: 'renders', label: 'Component renders', unit: '', better: 'lower' },
  ],
  Stage,
}
