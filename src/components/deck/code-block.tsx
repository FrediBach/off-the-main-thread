import { useMemo } from 'react'
import { highlight } from 'sugar-high'

export function CodeBlock({ file, code }: { file: string; code: string }) {
  const html = useMemo(() => highlight(code.trim(), file.endsWith('.css') ? { lang: 'css' } : undefined), [code, file])
  return (
    <figure className="overflow-hidden rounded-sm border bg-card">
      <figcaption className="border-b px-3.5 py-1.5 font-mono text-xs text-muted-foreground">{file}</figcaption>
      <pre className="code overflow-x-auto px-3.5 py-3 font-mono text-[12.5px] leading-[1.6]" tabIndex={0}>
        <code dangerouslySetInnerHTML={{ __html: html }} />
      </pre>
    </figure>
  )
}
