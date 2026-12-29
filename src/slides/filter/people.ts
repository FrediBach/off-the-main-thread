import { createRandom } from '@/lib/random'

export interface Person {
  id: number
  name: string
  team: string
  city: string
}

const FIRST = ['Anna', 'Luca', 'Mia', 'Noah', 'Lea', 'Elias', 'Nina', 'David', 'Sara', 'Jonas', 'Annika', 'Marco']
const LAST = ['Keller', 'Meier', 'Rossi', 'Favre', 'Brunner', 'Kessler', 'Weber', 'Costa', 'Huber', 'Steiner']
const TEAMS = ['Design', 'Sales', 'Support', 'Finance', 'Platform', 'Mobile']
const CITIES = ['Zurich', 'Bern', 'Basel', 'Geneva', 'Lugano']

export function createPeople(count: number): Person[] {
  const random = createRandom(count)
  const pick = (list: string[]) => list[Math.floor(random() * list.length)]
  return Array.from({ length: count }, (_, id) => ({
    id,
    name: `${pick(FIRST)} ${pick(LAST)}`,
    team: pick(TEAMS),
    city: pick(CITIES),
  }))
}

export function filterPeople(people: Person[], text: string): Person[] {
  const query = text.trim().toLowerCase()
  return query ? people.filter((person) => person.name.toLowerCase().includes(query)) : people
}

export const DAYS = 30
const WEEKEND = [5, 6]

export type DayKind = 'work' | 'weekend' | 'holiday'

/** Who is away when. One list of days per person. */
export function createCalendar(people: Person[]): DayKind[][] {
  const random = createRandom(people.length + 1)
  return people.map(() => {
    const from = Math.floor(random() * DAYS * 2)
    const to = from + 3 + Math.floor(random() * 10)
    return Array.from({ length: DAYS }, (_, day) =>
      WEEKEND.includes(day % 7) ? 'weekend' : day >= from && day < to ? 'holiday' : 'work',
    )
  })
}
