import { meta } from './meta'
import { useEffect, useRef, useState } from 'react'
import { nextPaint } from '@/lib/bench/frames'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps } from '@/lib/bench/types'
import { formatMetric, formatNumber } from '@/lib/format'
import { loadKernels } from '@/lib/wasm'
import { BarcodeChecker, createBarcodeFile } from './barcodes'

interface Outcome {
  invalid: number
  javascript: number
  wasm: number
}

function Stage({ variant, params }: StageProps) {
  const setup = useRef<Promise<{ file: Uint8Array; checker: BarcodeChecker }> | null>(null)
  const [outcome, setOutcome] = useState<Outcome | null>(null)

  useEffect(() => {
    setOutcome(null)
  }, [variant, params.codes])

  useEffect(() => {
    setup.current = null
  }, [params.codes])

  useScenario(async (ctx) => {
    const { codes } = ctx.params
    setOutcome(null)
    setup.current ??= loadKernels().then((kernels) => ({
      file: createBarcodeFile(codes),
      checker: new BarcodeChecker(kernels, codes),
    }))
    const { file, checker } = await setup.current
    const check = () => (ctx.variant === 'before' ? checker.oneByOne(file) : checker.allAtOnce(file))

    // Plain JavaScript as a yardstick, outside the timed run. Both sides get one call to warm up.
    checker.inJavaScript(file)
    check()
    await nextPaint()
    const jsStart = performance.now()
    checker.inJavaScript(file)
    const javascript = performance.now() - jsStart

    await ctx.begin()
    const start = performance.now()
    const invalid = check()
    const end = performance.now()
    ctx.span('Main', start, end, 'checking barcodes')
    await ctx.end()
    setOutcome({ invalid, javascript, wasm: end - start })
    return { check: end - start, copies: ctx.variant === 'before' ? codes : 1 }
  })

  const slowest = outcome ? Math.max(outcome.javascript, outcome.wasm) : 1
  return (
    <div className="flex h-full flex-col px-4 py-3 text-sm">
      <div className="flex justify-between">
        <span className="font-medium">barcodes.txt</span>
        <span className="text-muted-foreground">
          {outcome ? `${formatNumber(outcome.invalid)} of ${formatNumber(params.codes)} have a wrong check digit` : `${formatNumber(params.codes)} barcodes`}
        </span>
      </div>
      {outcome ? (
        <dl className="my-auto space-y-6">
          {([['Plain JavaScript, for reference', outcome.javascript, 'var(--ring)'],
            [variant === 'before' ? 'WebAssembly, one barcode at a time' : 'WebAssembly, whole file at once', outcome.wasm, `var(--${variant})`]] as const
          ).map(([label, ms, colour]) => (
            <div key={label}>
              <dt className="flex justify-between">{label}<span>{formatMetric(ms, 'ms')}</span></dt>
              <dd className="mt-1.5 h-4 min-w-0.5 rounded-r-[4px]" style={{ width: `${(ms / slowest) * 100}%`, background: colour }} />
            </div>
          ))}
        </dl>
      ) : (
        <p className="m-auto max-w-[46ch] text-center text-muted-foreground">
          Run it to check the file. The result is shown next to the same check in plain JavaScript.
        </p>
      )}
    </div>
  )
}

export const boundarySlide: SlideDef = {
  ...meta,
  question: 'Does it take longer to copy a barcode or to check it?',
  problem: 'A product import verifies the check digit of each barcode. WebAssembly takes at least as long as JavaScript and runs slower in Chrome. It cannot read JavaScript strings directly. Encoding each barcode in WebAssembly memory takes longer than the check itself.',
  fix: 'The file already contains the barcodes as bytes. Copy those bytes into WebAssembly memory once. Use one call to loop over them without creating any strings.',
  caveat: 'The calls cost little. Most of the time goes into creating and copying strings. If each item takes a lot of work, one call per item is fine. If you start with JavaScript strings, you still need to encode them, so you save less time.',
  library: {
    name: 'wasm-bindgen',
    url: 'https://github.com/wasm-bindgen/wasm-bindgen',
    description: 'generates JavaScript bindings for Rust functions. Pass the barcodes as one byte array to avoid encoding a string per call.',
  },
  variants: {
    before: {
      label: 'one barcode at a time',
      file: 'import.ts',
      code: `
const text = new TextDecoder().decode(file)

for (const code of text.split('\\n')) {
  // Copy 13 characters, check 13 digits, repeat.
  encoder.encodeInto(code, slot)
  if (!wasm.isValidEan(slotPtr)) invalid++
}`,
    },
    after: {
      label: 'whole file at once',
      file: 'import.ts and assembly/index.ts',
      code: `
// import.ts
new Uint8Array(wasm.memory.buffer, codesPtr).set(file)
invalid = wasm.checkEans(codesPtr, 14, resultsPtr, count)

// assembly/index.ts (AssemblyScript)
for (let i = 0; i < count; i++) {
  const valid = isValidEan(codes + i * stride)
  store<u8>(results + i, !valid)
  if (!valid) invalid++
}`,
    },
  },
  Stage,
}
