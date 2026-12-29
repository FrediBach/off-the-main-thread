import { describe, expect, it } from 'vitest'
import { slides } from '@/slides'
import { SHARED_INSTRUCTION, SKILL_NAME, buildSkill, standalonePrompt } from './skill'

describe('performance skill', () => {
  const skill = buildSkill(slides)

  it('contains the prompt of every slide once', () => {
    for (const { agent } of slides) {
      expect(skill.split(`### ${agent.title}\n\n${agent.prompt}\n`)).toHaveLength(2)
    }
  })
  it('includes the shared instruction once per export', () => {
    expect(skill.split(SHARED_INSTRUCTION)).toHaveLength(2)
    for (const { agent } of slides) {
      expect(standalonePrompt(agent.prompt)).toBe(`${SHARED_INSTRUCTION} ${agent.prompt}`)
    }
  })
  it('gives a review without a trace a read-only path', () => {
    const review = skill.split('## Review only')[1].split('## Implementation')[0]
    expect(review).toContain('Leave files unchanged')
    expect(review).toContain('observable code behaviour')
    expect(review).toContain('unmeasured')
    expect(review).toContain('propose a reproduction')
  })
  it('leaves small lists alone and protects other views when transferring a photo', () => {
    expect(skill).toContain('Leave lists of a few dozen items alone')
    expect(skill).toContain('If other views still need the buffer, copy the required range')
    expect(skill).toContain('worker.postMessage({ pixels }, [pixels.buffer])')
    const photo = new Uint8Array([12, 34, 56, 78])
    const other = photo.subarray(0, 2)
    const pixels = photo.slice(1, 3)
    const received = structuredClone({ pixels }, { transfer: [pixels.buffer] })
    expect([...received.pixels]).toEqual([34, 56])
    expect([...other]).toEqual([12, 34])
    expect(pixels.byteLength).toBe(0)
  })
  it('keeps field metrics separate from local interaction, navigation and memory diagnostics', () => {
    for (const phrase of ['75th percentile', 'LCP', 'INP', 'CLS', 'presentation delay', 'cold and repeat navigations',
      'retained memory after collection', 'bound queues', 'pause invisible visual updates']) {
      expect(skill).toContain(phrase)
    }
  })
  it('starts with valid frontmatter', () => {
    const [, name, description] = skill.match(/^---\nname: (.+)\ndescription: (.+)\n---\n/) ?? []
    expect(name).toBe(SKILL_NAME)
    expect(name).toMatch(/^[a-z0-9-]{1,64}$/)
    expect(description.length).toBeLessThanOrEqual(1024)
    // An unquoted YAML value must not contain these.
    expect(description).not.toMatch(/: | #/)
  })
})
