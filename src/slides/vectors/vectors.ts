import { createRandom } from '@/lib/random'
import { type Kernels, allocate } from '@/wasm/kernels'

export const DIMS = 384

export const TOPICS = [
  { query: 'my parcel never arrived', articles: ['Track a delayed parcel', 'Report a lost delivery', 'What the courier status means', 'Claim a refund for a lost parcel'] },
  { query: 'charged twice on my card', articles: ['Duplicate card payments', 'When refunds reach your bank', 'Read your invoice', 'Dispute a payment'] },
  { query: 'can’t log in any more', articles: ['Reset your password', 'Recover a locked account', 'Change your sign-in email', 'Set up two-step sign-in'] },
  { query: 'sofa too big, send it back', articles: ['Return bulky items', 'Book a pick-up for returns', 'Return window for furniture', 'Exchange for another size'] },
]
const OTHER = ['Gift cards', 'Store opening hours', 'Assembly service', 'Product care', 'Loyalty points', 'Newsletter settings', 'Trade accounts', 'Recycling']
const CLUSTERS = TOPICS.length + OTHER.length

export function articleTitle(index: number): string {
  const cluster = index % CLUSTERS
  const topic = TOPICS[cluster]
  if (!topic) return OTHER[cluster - TOPICS.length]
  return topic.articles[Math.floor(index / CLUSTERS) % topic.articles.length]
}

function normalise(vector: Float32Array) {
  let sum = 0
  for (const x of vector) sum += x * x
  const scale = 1 / Math.sqrt(sum)
  for (let i = 0; i < vector.length; i++) vector[i] *= scale
}

function clusterCentre(cluster: number): Float32Array {
  const random = createRandom(1000 + cluster)
  return Float32Array.from({ length: DIMS }, () => random() - 0.5)
}

/** Synthetic stand-ins for model embeddings: unit vectors scattered around one centre per topic. */
export class VectorIndex {
  readonly matrix: Float32Array
  private query: Float32Array
  private scores: Float32Array
  private pointers: number[]
  private centres = Array.from({ length: CLUSTERS }, (_, i) => clusterCentre(i))

  constructor(private kernels: Kernels, readonly count: number) {
    this.pointers = allocate(kernels, [DIMS * 4, count * DIMS * 4, count * 4])
    const [query, matrix, scores] = this.pointers
    const { buffer } = kernels.memory
    this.query = new Float32Array(buffer, query, DIMS)
    this.matrix = new Float32Array(buffer, matrix, count * DIMS)
    this.scores = new Float32Array(buffer, scores, count)
  }

  fill(from: number, to: number) {
    const random = createRandom(from + 1)
    for (let i = from; i < Math.min(to, this.count); i++) {
      const row = this.matrix.subarray(i * DIMS, (i + 1) * DIMS)
      const centre = this.centres[i % CLUSTERS]
      for (let d = 0; d < DIMS; d++) row[d] = centre[d] + (random() - 0.5) * 1.6
      normalise(row)
    }
  }

  setQuery(topic: number, variation = 0) {
    const random = createRandom(topic * 97 + variation)
    const centre = this.centres[topic]
    for (let d = 0; d < DIMS; d++) this.query[d] = centre[d] + (random() - 0.5) * 0.4
    normalise(this.query)
  }

  scoreJs(): Float32Array {
    const { query, matrix, scores, count } = this
    for (let i = 0; i < count; i++) {
      const offset = i * DIMS
      let sum = 0
      for (let d = 0; d < DIMS; d++) sum += query[d] * matrix[offset + d]
      scores[i] = sum
    }
    return scores
  }

  scoreWasm(): Float32Array {
    const [query, matrix, scores] = this.pointers
    this.kernels.dotAll(query, matrix, scores, this.count, DIMS)
    return this.scores
  }
}

export interface Match {
  index: number
  score: number
}

export function topMatches(scores: Float32Array, k: number): Match[] {
  const best: Match[] = []
  for (let index = 0; index < scores.length; index++) {
    const score = scores[index]
    if (best.length === k && score <= best[k - 1].score) continue
    let at = best.length
    while (at > 0 && best[at - 1].score < score) at--
    best.splice(at, 0, { index, score })
    if (best.length > k) best.pop()
  }
  return best
}
