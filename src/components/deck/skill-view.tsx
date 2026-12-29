import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SKILL_NAME, buildSkill } from '@/lib/skill'
import { skillPage, slides } from '@/slides'
import { CopyButton } from './copy-button'

const skill = buildSkill(slides)
const path = `.claude/skills/${SKILL_NAME}/SKILL.md`

function download() {
  const url = URL.createObjectURL(new Blob([skill], { type: 'text/markdown' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'SKILL.md'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url))
}

/** The last slide: the prompts of all others as one skill file. */
export function SkillView() {
  return (
    <article className="grid gap-x-9 gap-y-8 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(340px,5fr)_minmax(0,8fr)] lg:px-9">
      <div className="min-w-0">
        <h1 className="text-[2rem] leading-[1.08] font-bold tracking-[-0.04em] text-balance">{skillPage.title}</h1>
        <div className="mt-5 max-w-[62ch] space-y-4 text-[0.98rem] leading-relaxed">
          <p>
            Coding agents write more and more of our front ends. This skill gives them the prompts from all
            the other slides. Ask for a review to get a diagnosis and a way to reproduce the issue without changing files.
            For implementation, ask it to measure a real interaction before and after a change.
          </p>
          <section>
            <h2 className="font-semibold">Use it in Claude Code</h2>
            <p>
              Save the file in your project as <code className="font-mono text-[0.86em] wrap-anywhere">{path}</code>.
              Claude loads it when a task is about performance, or when you type{' '}
              <code className="font-mono text-[0.86em] whitespace-nowrap">/{SKILL_NAME}</code>.
            </p>
          </section>
          <section>
            <h2 className="font-semibold">Use it with another agent</h2>
            <p>
              The file is plain Markdown. If your agent does not support skills, save it in your repository and link to it
              from the agent’s instructions, for example <code className="font-mono text-[0.86em]">AGENTS.md</code>.
            </p>
          </section>
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          <CopyButton text={skill} label="Copy the skill" size="lg" />
          <Button variant="outline" size="lg" onClick={download}>
            <Download data-icon="inline-start" /> Download SKILL.md
          </Button>
        </div>
        <section className="mt-6 max-w-[62ch] text-sm leading-relaxed text-muted-foreground">
          <h2 className="font-semibold text-foreground">Trade-off</h2>
          <p>
            A skill gives an agent good habits, not measurements. Without a browser and realistic data it can only guess
            where the time goes, so ask for numbers before and after. If you need just one technique, the prompt on its
            slide is shorter and more direct.
          </p>
        </section>
      </div>

      <figure className="min-w-0 self-start overflow-hidden rounded-sm border bg-card">
        <figcaption className="border-b px-3.5 py-1.5 font-mono text-xs text-muted-foreground">{path}</figcaption>
        <pre
          className="max-h-[calc(100dvh-10rem)] overflow-y-auto px-4 py-3 font-mono text-[12.5px] leading-[1.6] wrap-anywhere whitespace-pre-wrap"
          tabIndex={0}
        >
          {skill}
        </pre>
      </figure>
    </article>
  )
}
