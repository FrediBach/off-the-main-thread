import { describe, expect, it } from 'vitest'
import { slides } from '@/slides'
import { SEGMENTS, gainOf, gains, litSegments } from './gains'
import { measured } from './measured'

describe('gains in the navigation', () => {
  it('have a measurement of the first metric of every slide', () => {
    expect(Object.keys(measured).sort()).toEqual(slides.map((slide) => slide.id).sort())
    for (const slide of slides) expect(measured[slide.id].metric, slide.id).toBe(slide.metrics[0].key)
  })
  it('are above 1 for every slide that can be measured', () => {
    for (const slide of slides) {
      const ratio = gains[slide.id]!.ratio
      if (ratio !== null) expect(ratio, slide.id).toBeGreaterThan(1)
    }
  })
  it('respect metrics where higher is better', () => {
    const slide = slides.find((s) => s.metrics[0].better === 'higher')!
    expect(gainOf(slide, { before: 20, after: 120 }).ratio).toBe(6)
  })
  it('light segments logarithmically, from one to all', () => {
    expect([1.1, 10, 100, 1000, 5000].map(litSegments)).toEqual([1, 2, 4, SEGMENTS, SEGMENTS])
  })
})
