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
  id: 'wasm-boundary',
  chapter: 'WebAssembly',
  title: 'Moving a check to WebAssembly did not make it faster',
  question: 'How much does copying strings cost compared with checking them?',
  problem: 'A product import verifies the check digit of each barcode. The function was moved to WebAssembly, but the import is no quicker than with plain JavaScript, and in Chrome it is clearly slower. WebAssembly cannot read JavaScript strings, so each barcode is first encoded into its memory. For a check this short, that costs more than the check.',
  fix: 'Move the data across once. The barcodes come from a file, which is bytes already. Copy those bytes into WebAssembly memory in one go and let a single call loop over them. No strings are created at all.',
  caveat: 'The calls themselves are cheap; creating and copying the strings is what costs. If each item needs a lot of work, calling once per item is fine. Strings that already exist in JavaScript have to be encoded either way, which shrinks the gain.',
  agent: {
    title: 'Cross into WebAssembly once',
    prompt: 'If a WebAssembly port is no faster, check how the data gets in and out before you tune the function itself. Look for strings that are encoded, or small copies that are made, for each item. Copy the original bytes across once and let a single call loop over all items. If the data exists only as JavaScript strings, include the encoding in your measurements. If the work per item is tiny as well, plain JavaScript is probably the better choice.',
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
  params: [{
    id: 'codes', label: 'File size', initial: 1000000,
    options: [200000, 1000000, 2000000].map((value) => ({ value, label: `${formatNumber(value)} barcodes` })),
  }],
  metrics: [
    { key: 'check', label: 'Time to check', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'copies', label: 'Copies into WASM', unit: '', better: 'lower' },
  ],
  Stage,
}
