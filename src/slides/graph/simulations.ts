import { rgba } from '@/lib/gpu'
import { themeColor } from '@/lib/theme'
import { fitCanvas } from '@/lib/use-size'
import { type Network, VIEW, createNodes, graphShader, heatAt, stepOnCpu } from './network'

export interface Simulation {
  /** Back to the starting cloud. */
  reset(): void
  /** Computes and draws one step. `done` resolves when the GPU has finished it. */
  step(): { done: Promise<unknown> }
  destroy(): void
}

/** Radius of a node with a single link. The area grows with the number of links. */
const DOT = 0.7
const LINE_ALPHA = 0.45

const scaleFor = (width: number, height: number) => ({ x: height / 2 / VIEW, y: height / 2 / VIEW, cx: width / 2, cy: height / 2 })

export function createCpuSimulation(canvas: HTMLCanvasElement, network: Network): Simulation {
  const context = canvas.getContext('2d')!
  const forces = new Float32Array(network.count * 2)
  let nodes = createNodes(network.count)
  let steps = 0

  const draw = () => {
    const { width, height, ratio } = fitCanvas(canvas)
    const { x, y, cx, cy } = scaleFor(width, height)
    const { edges, count, offsets } = network
    context.clearRect(0, 0, width, height)
    context.strokeStyle = themeColor('ring')
    context.globalAlpha = LINE_ALPHA
    context.lineWidth = 1
    context.beginPath()
    for (let e = 0; e < edges.length; e += 2) {
      context.moveTo(cx + nodes[edges[e] * 4] * x, cy - nodes[edges[e] * 4 + 1] * y)
      context.lineTo(cx + nodes[edges[e + 1] * 4] * x, cy - nodes[edges[e + 1] * 4 + 1] * y)
    }
    context.stroke()
    context.globalAlpha = 1
    context.fillStyle = themeColor('foreground')
    for (let i = 0; i < count; i++) {
      const size = 2 * DOT * ratio * Math.sqrt(offsets[i + 1] - offsets[i])
      context.fillRect(cx + nodes[i * 4] * x - size / 2, cy - nodes[i * 4 + 1] * y - size / 2, size, size)
    }
  }

  return {
    reset() {
      nodes = createNodes(network.count)
      steps = 0
      draw()
    },
    step() {
      stepOnCpu(nodes, forces, network, heatAt(steps++))
      draw()
      return { done: Promise.resolve() }
    },
    destroy() {},
  }
}

export function createGpuSimulation(canvas: HTMLCanvasElement, network: Network, device: GPUDevice): Simulation {
  const context = canvas.getContext('webgpu')!
  const format = navigator.gpu.getPreferredCanvasFormat()
  context.configure({ device, format, alphaMode: 'premultiplied' })
  const module = device.createShaderModule({ code: graphShader })
  const over: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }
  const targets = [{ format, blend: { color: over, alpha: over } }]
  const move = device.createComputePipeline({ layout: 'auto', compute: { module, entryPoint: 'step' } })
  const lines = device.createRenderPipeline({
    layout: 'auto',
    vertex: { module, entryPoint: 'lineVertex' },
    fragment: { module, entryPoint: 'lineColour', targets },
    primitive: { topology: 'line-list' },
  })
  const dots = device.createRenderPipeline({
    layout: 'auto',
    vertex: { module, entryPoint: 'dotVertex' },
    fragment: { module, entryPoint: 'dotColour', targets },
    primitive: { topology: 'triangle-strip' },
  })

  const { STORAGE, UNIFORM, COPY_DST } = GPUBufferUsage
  const buffers: GPUBuffer[] = []
  const buffer = (size: number, usage: number) => {
    const created = device.createBuffer({ size, usage: usage | COPY_DST })
    buffers.push(created)
    return created
  }
  const upload = (data: Uint32Array<ArrayBuffer>) => {
    const target = buffer(data.byteLength, STORAGE)
    device.queue.writeBuffer(target, 0, data)
    return target
  }
  const bind = (pipeline: GPUComputePipeline | GPURenderPipeline, resources: Record<number, GPUBuffer>) =>
    device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: Object.entries(resources).map(([binding, resource]) => ({ binding: Number(binding), resource: { buffer: resource } })),
    })

  // Each step reads one buffer and writes the other, then they swap roles.
  const nodes = [0, 1].map(() => buffer(network.count * 16, STORAGE))
  const offsets = upload(network.offsets)
  const neighbours = upload(network.neighbours)
  const edges = upload(network.edges)
  const stepUniforms = buffer(16, UNIFORM)
  const viewUniforms = buffer(48, UNIFORM)
  const groups = [0, 1].map((from) => ({
    move: bind(move, { 0: stepUniforms, 1: nodes[from], 2: nodes[1 - from], 3: offsets, 4: neighbours }),
    lines: bind(lines, { 0: viewUniforms, 1: nodes[from], 2: edges }),
    dots: bind(dots, { 0: viewUniforms, 1: nodes[from], 3: offsets }),
  }))
  let current = 0
  let steps = 0

  const run = (compute: boolean) => {
    const { width, height, ratio } = fitCanvas(canvas)
    const { x, y } = scaleFor(width, height)
    const [r, g, b] = rgba(themeColor('ring'))
    const line = [r * LINE_ALPHA, g * LINE_ALPHA, b * LINE_ALPHA, LINE_ALPHA]
    const toClip = [2 / width, 2 / height]
    device.queue.writeBuffer(viewUniforms, 0, new Float32Array([
      x * toClip[0], y * toClip[1], DOT * ratio * toClip[0], DOT * ratio * toClip[1], ...line, ...rgba(themeColor('foreground')),
    ]))
    const encoder = device.createCommandEncoder()
    if (compute) {
      const data = new ArrayBuffer(16)
      new Uint32Array(data)[0] = network.count
      new Float32Array(data)[1] = heatAt(steps++)
      device.queue.writeBuffer(stepUniforms, 0, data)
      const pass = encoder.beginComputePass()
      pass.setPipeline(move)
      pass.setBindGroup(0, groups[current].move)
      pass.dispatchWorkgroups(Math.ceil(network.count / 64))
      pass.end()
      current = 1 - current
    }
    const pass = encoder.beginRenderPass({
      colorAttachments: [{ view: context.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }],
    })
    pass.setPipeline(lines)
    pass.setBindGroup(0, groups[current].lines)
    pass.draw(network.edges.length)
    pass.setPipeline(dots)
    pass.setBindGroup(0, groups[current].dots)
    pass.draw(4, network.count)
    pass.end()
    device.queue.submit([encoder.finish()])
  }

  return {
    reset() {
      current = 0
      steps = 0
      device.queue.writeBuffer(nodes[0], 0, createNodes(network.count))
      run(false)
    },
    step() {
      run(true)
      return { done: device.queue.onSubmittedWorkDone() }
    },
    destroy() {
      for (const used of buffers) used.destroy()
      context.unconfigure()
    },
  }
}
