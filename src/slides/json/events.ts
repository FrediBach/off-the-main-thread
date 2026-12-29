import { createRandom } from '@/lib/random'

export interface LogEvent {
  id: number
  time: string
  level: 'info' | 'warning' | 'error'
  message: string
  user: { id: number; country: string }
  tags: string[]
}

const MESSAGES = ['Order placed', 'Payment declined', 'Address changed', 'Stock updated', 'Newsletter opened', 'Password reset']
const COUNTRIES = ['CH', 'DE', 'AT', 'FR', 'IT']
const TAGS = ['web', 'app', 'store', 'api', 'batch']

export function createEvents(count: number): LogEvent[] {
  const random = createRandom(count)
  const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length)]
  const start = Date.UTC(2026, 11, 1)
  return Array.from({ length: count }, (_, i) => {
    const roll = random()
    return {
      id: i + 1,
      time: new Date(start + i * 7000).toISOString(),
      level: roll < 0.9 ? 'info' : roll < 0.98 ? 'warning' : 'error',
      message: pick(MESSAGES),
      user: { id: Math.floor(random() * 5000), country: pick(COUNTRIES) },
      tags: [pick(TAGS), pick(TAGS)],
    }
  })
}
