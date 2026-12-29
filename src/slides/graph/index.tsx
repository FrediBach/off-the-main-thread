import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { median, nextFrame } from '@/lib/bench/frames'
import { useScenario } from '@/lib/bench/scenario-context'
import type { SlideDef, StageProps } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'
import { getGpuDevice } from '@/lib/gpu'
import { useIsDark } from '@/lib/theme'
import { createNetwork } from './network'
import { type Simulation, createCpuSimulation, createGpuSimulation } from './simulations'

const BENCH_STEPS = 60
const SETTLE_STEPS = 240

function Stage({ variant, params, running }: StageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const simulation = useRef<Promise<Simulation> | null>(null)
  /** Changing this stops the loop started by the button. */
  const playing = useRef(0)
  const [active, setActive] = useState(false)
  const dark = useIsDark()

  useEffect(() => {
    const canvas = canvasRef.current!
    const loading = (async () => {
      const network = createNetwork(params.nodes)
      if (variant === 'before') return createCpuSimulation(canvas, network)
      const device = await getGpuDevice()
      if (!device) throw new Error('WebGPU is not available.')
      return createGpuSimulation(canvas, network, device)
    })()
    simulation.current = loading
    let live = true
    loading.then((s) => live && s.reset()).catch(() => {}) // Surfaces in the scenario.
    return () => {
      live = false
      playing.current++
      setActive(false)
      loading.then((s) => s.destroy()).catch(() => {})
    }
  }, [variant, params.nodes, dark])

  const stop = () => {
    playing.current++
    setActive(false)
  }

  const play = async () => {
    const turn = ++playing.current
    const sim = await simulation.current!
    if (turn !== playing.current) return
    setActive(true)
    sim.reset()
    for (let i = 0; i < SETTLE_STEPS; i++) {
      await nextFrame()
      if (turn !== playing.current) return
      sim.step()
    }
    setActive(false)
  }

  useScenario(async (ctx) => {
    stop()
    const sim = await simulation.current!
    sim.reset()
    await sim.step().done // Compile before timing.
    sim.reset()
    await ctx.begin()

    const times: number[] = []
    let main = 0
    for (let i = 0; i < BENCH_STEPS; i++) {
      ctx.signal.throwIfAborted()
      const start = performance.now()
      const { done } = sim.step()
      const submitted = performance.now()
      main += submitted - start
      ctx.span('Main', start, submitted, ctx.variant === 'before' ? 'computing and drawing' : 'recording commands')
      const finished = done.then(() => {
        const end = performance.now()
        times.push(end - start)
        if (ctx.variant === 'after') ctx.span('GPU', submitted, end, 'computing and drawing')
      })
      await Promise.all([finished, nextFrame()])
    }
    await ctx.end()
    return { step: median(times), main }
  })

  return (
    <div className="flex h-full flex-col px-4 py-3 text-sm">
      <div className="flex items-center justify-between">
        <span>{formatNumber(params.nodes)} modules and their dependencies</span>
        <Button variant="outline" size="sm" disabled={running} onClick={() => (active ? stop() : void play().catch(() => {}))}>
          {active ? 'Stop' : 'Scatter and settle'}
        </Button>
      </div>
      <canvas
        key={`${variant}-${params.nodes}-${dark}`}
        ref={canvasRef}
        role="img"
        aria-label="Dependency graph"
        className="min-h-0 w-full flex-1"
      />
    </div>
  )
}

export const graphSlide: SlideDef = {
  id: 'force-graph',
  chapter: 'WebGPU',
  title: 'A dependency graph crawls into place',
  question: 'How quickly can each version move the nodes one step?',
  problem: 'A developer portal draws all modules of a codebase as a network. To untangle it, each node pushes all others away while links pull their ends together, step after step, a few hundred times. With 10,000 nodes, a single step has 50 million pairs to work out.',
  fix: 'Calculate the forces in a compute shader, one run per node, all in parallel. The positions stay on the graphics card, where the same buffer feeds the drawing. JavaScript only says “next step”.',
  caveat: 'The shader still compares every node with all others, just very fast. The Barnes-Hut algorithm skips most of these pairs and is worth trying on the CPU first. d3-force uses it, and in a worker it copes with a few thousand nodes.',
  agent: {
    title: 'Simulate on the GPU',
    prompt: 'When every item affects every other, reduce the number of pairs first: try an algorithm such as Barnes-Hut, in a worker. If that is still too slow, move the simulation to a WebGPU compute shader with one run per item. Read from one buffer, write to another, and swap them after each step. Draw directly from the position buffer instead of reading it back. Keep a CPU fallback for browsers without WebGPU.',
  },
  variants: {
    before: {
      label: 'JavaScript on the CPU',
      file: 'graph.ts',
      code: `
function step() {
  for (let i = 0; i < count; i++) {
    for (let j = i + 1; j < count; j++) {
      // One force, applied to both nodes.
      const force = repulsion(nodes[i], nodes[j])
      push(nodes[i], force)
      push(nodes[j], negate(force))
    }
    pullTowardsNeighbours(nodes[i])
  }
  moveAndDraw(nodes)
  requestAnimationFrame(step)
}`,
    },
    after: {
      label: 'WebGPU compute shader',
      file: 'graph.wgsl',
      code: `
@compute @workgroup_size(64)
fn step(@builtin(global_invocation_id) id: vec3u) {
  let node = nodes[id.x];
  var push = vec2f(0.0);

  for (var j = 0u; j < count; j++) {
    let d = node.position - nodes[j].position;
    push += d * repulsion(dot(d, d));
  }
  // Read from one buffer, write to the other,
  // so no node sees a half-finished step.
  moved[id.x] = move(node, push + pullOfNeighbours(id.x));
}`,
    },
  },
  params: [{
    id: 'nodes', label: 'Size of the graph', initial: 10000,
    options: [2000, 5000, 10000].map((value) => ({ value, label: `${formatNumber(value)} nodes` })),
  }],
  metrics: [
    { key: 'step', label: 'Median time per step', unit: 'ms', better: 'lower' },
    { key: 'total', label: `${BENCH_STEPS} steps`, unit: 'ms', better: 'lower' },
    { key: 'main', label: 'Main thread work', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
  ],
  requires: 'webgpu',
  Stage,
}
