import type { AgentGuidance } from '@/lib/bench/types'
import { standalonePrompt } from '@/lib/skill'
import { CopyButton } from './copy-button'

/** The prompt of one slide. Copying keeps the Markdown backticks that are shown as code here. */
export function AgentPrompt({ agent }: { agent: AgentGuidance }) {
  const prompt = standalonePrompt(agent.prompt)
  return (
    <section className="rounded-sm border bg-card">
      <div className="flex items-center justify-between gap-3 border-b py-1.5 pr-2 pl-3.5">
        <h2 className="text-sm font-semibold">Prompt for your coding agent</h2>
        <CopyButton text={prompt} label="Copy" variant="outline" size="sm" />
      </div>
      <p className="px-3.5 py-3 text-sm leading-relaxed">
        {prompt.split('`').map((part, i) =>
          i % 2 ? <code key={i} className="font-mono text-[0.86em] wrap-anywhere text-(--code-fn)">{part}</code> : part,
        )}
      </p>
    </section>
  )
}
