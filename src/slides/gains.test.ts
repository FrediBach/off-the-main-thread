import { describe, expect, it } from 'vitest'
import { slides } from '@/slides'
import { SEGMENTS, gainOf, litSegments } from './gains'
import { measured } from './measured'

describe('gains in the navigation', () => {
  it('links each unique route to its own demo and prompt', async () => {
    expect(new Set(slides.map((s) => s.id)).size).toBe(slides.length)
    for (const { id, load, agent } of slides) {
      const slide = await load()
      expect(slide.id).toBe(id)
      expect(slide.agent).toEqual(agent)
    }
  })
  it('have a measurement of the first metric of every slide', () => {
    expect(Object.keys(measured).sort()).toEqual(slides.map((slide) => slide.id).sort())
    for (const slide of slides) expect(measured[slide.id].metric, slide.id).toBe(slide.metrics[0].key)
  })
  it.each([
    ['improvement', 10, 2],
    ['parity', 100, 0],
    ['regression', 200, 0],
  ] as const)('shows the correct segments for %s', (_, after, segments) => {
    const gain = gainOf(slides[0], { before: 100, after })
    expect(litSegments(gain.ratio!)).toBe(segments)
  })
  it('distinguishes unavailable data from parity', () => {
    expect(gainOf(slides[0], { before: 100, after: null })).toMatchObject({ ratio: null, summary: 'not measurable' })
  })
  it('respect metrics where higher is better', () => {
    const slide = slides.find((s) => s.metrics[0].better === 'higher')!
    expect(gainOf(slide, { before: 20, after: 120 }).ratio).toBe(6)
  })
  it('light segments logarithmically, from one to all', () => {
    expect([1.1, 10, 100, 1000, 5000].map(litSegments)).toEqual([1, 2, 4, SEGMENTS, SEGMENTS])
  })
})
