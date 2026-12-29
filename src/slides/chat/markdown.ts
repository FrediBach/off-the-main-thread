import { createRandom } from '@/lib/random'

export type Block =
  | { kind: 'heading' | 'paragraph' | 'code'; text: string }
  | { kind: 'list'; items: string[] }

/**
 * Cuts Markdown into blocks. Everything in `finished` stays as it is, whatever comes next.
 * `open` is the block at the end, which may still grow. Only complete lines are judged.
 */
export function splitBlocks(text: string): { finished: string[]; open: string } {
  const finished: string[] = []
  let from = 0
  let at = 0
  let inCode = false
  const finishAt = (end: number) => {
    const block = text.slice(from, end).trim()
    if (block) finished.push(block)
    from = end
  }
  for (let end = text.indexOf('\n'); end !== -1; end = text.indexOf('\n', at)) {
    const line = text.slice(at, end)
    if (line.startsWith('```')) {
      finishAt(inCode ? end + 1 : at)
      inCode = !inCode
    } else if (!inCode && line === '') finishAt(end + 1)
    at = end + 1
  }
  return { finished, open: text.slice(from) }
}

export function parseBlock(source: string): Block {
  if (source.startsWith('```')) {
    const lines = source.split('\n').slice(1)
    if (lines.at(-1)?.startsWith('```')) lines.pop()
    return { kind: 'code', text: lines.join('\n') }
  }
  if (source.startsWith('#')) return { kind: 'heading', text: source.replace(/^#+\s*/, '') }
  if (source.startsWith('- ')) return { kind: 'list', items: source.slice(2).split('\n- ') }
  return { kind: 'paragraph', text: source }
}

const TOPICS = ['the booking form', 'the invoice export', 'the customer list', 'the price service', 'the login page', 'the search index']
const PARAGRAPHS = [
  'Start with **one small step** that you can ship on its own. Move the validation of @ into a shared module, and call it from the old code first, so nothing changes for users.',
  'The current version of @ mixes loading, checking and saving. That makes it hard to test. Keep `load()` and `save()` at the edges, and turn everything in between into **plain functions**.',
  'Before you delete the old path of @, run both versions side by side for a week. Log each difference, and switch over once the log stays empty.',
]
const POINTS = ['Write a test that fails today', 'Move the types to `shared/types.ts`', '**Keep the old URL** working', 'Log the time of each request', 'Remove the feature flag at the end']
const CODE = `export async function save(order: Order, retries = 3): Promise<Result> {
  const errors = validate(order)
  if (errors.length > 0) return { ok: false, errors }

  for (let attempt = 1; attempt <= retries; attempt++) {
    const response = await fetch(\`/api/orders/\${order.id}\`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(order),
    })
    if (response.ok) return { ok: true, order: await response.json() }
    if (response.status < 500) break // Trying again will not help.
    await wait(200 * 2 ** attempt)
  }
  return { ok: false, errors: ['The order could not be saved.'] }
}`

/** An answer of a coding assistant with at least `length` characters. */
export function createAnswer(length: number): string {
  const random = createRandom(11)
  const pick = (list: string[]) => list[Math.floor(random() * list.length)]
  let text = ''
  for (let step = 1; text.length < length; step++) {
    const topic = pick(TOPICS)
    text += `## Step ${step}: rework ${topic}\n\n`
    text += `${pick(PARAGRAPHS).replace('@', topic)}\n\n`
    text += `- ${pick(POINTS)}\n- ${pick(POINTS)}\n- ${pick(POINTS)}\n\n`
    text += `\`\`\`ts\n${CODE}\n\`\`\`\n\n`
  }
  return text
}
