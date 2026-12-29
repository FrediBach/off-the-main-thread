import { describe, expect, it } from 'vitest'
import { slides } from '@/slides'
import { SKILL_NAME, buildSkill } from './skill'

describe('performance skill', () => {
  const skill = buildSkill(slides)

  it('contains the prompt of every slide once', () => {
    for (const { agent } of slides) {
      expect(skill.split(`### ${agent.title}\n\n${agent.prompt}\n`)).toHaveLength(2)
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
