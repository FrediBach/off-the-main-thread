import { rgba } from '@/lib/gpu'
import { themeColor } from '@/lib/theme'
import { GRID_HEIGHT, GRID_WIDTH, RADIUS, heatmapShader, splatDensity } from './visits'

export interface HeatmapRenderer {
  /** Resolves when the result is ready to show. `submitted` is when the main thread was done with it. */
  render(hour: number): Promise<{ submitted: number }>
  destroy(): void
}

const ramp = () => ({
  back: rgba(themeColor('card')),
  low: rgba(themeColor('heat-low')),
  high: rgba(themeColor('heat-high')),
})

export function createCpuHeatmap(canvas: HTMLCanvasElement, visits: Float32Array): HeatmapRenderer {
  const context = canvas.getContext('2d')!
  const grid = new Float32Array(GRID_WIDTH * GRID_HEIGHT)
  return {
    async render(hour) {
      const peak = splatDensity(visits, hour, grid)
      const image = context.createImageData(GRID_WIDTH, GRID_HEIGHT)
      const { back, low, high } = ramp()
      for (let i = 0; i < grid.length; i++) {
        const t = grid[i] / peak
        const a = Math.min(t * 3, 1)
        const b = Math.max(0, t * 1.5 - 0.5)
        for (let c = 0; c < 4; c++) {
          const base = back[c] + (low[c] - back[c]) * a
          image.data[i * 4 + c] = (base + (high[c] - base) * b) * 255
        }
      }
      context.putImageData(image, 0, 0)
      return { submitted: performance.now() }
    },
    destroy() {},
  }
}

export function createGpuHeatmap(canvas: HTMLCanvasElement, visits: Float32Array<ArrayBuffer>, device: GPUDevice): HeatmapRenderer {
  const context = canvas.getContext('webgpu')!
  const format = navigator.gpu.getPreferredCanvasFormat()
  context.configure({ device, format, alphaMode: 'opaque' })
  const module = device.createShaderModule({ code: heatmapShader })
  const splat = device.createComputePipeline({ layout: 'auto', compute: { module, entryPoint: 'splat' } })
  const findPeak = device.createComputePipeline({ layout: 'auto', compute: { module, entryPoint: 'findPeak' } })
  const draw = device.createRenderPipeline({
    layout: 'auto',
    vertex: { module, entryPoint: 'fullscreen' },
    fragment: { module, entryPoint: 'shade', targets: [{ format }] },
  })

  const { STORAGE, UNIFORM, COPY_DST } = GPUBufferUsage
  const cells = GRID_WIDTH * GRID_HEIGHT
  const uniforms = device.createBuffer({ size: 64, usage: UNIFORM | COPY_DST })
  const points = device.createBuffer({ size: visits.byteLength, usage: STORAGE | COPY_DST })
  const grid = device.createBuffer({ size: cells * 4, usage: STORAGE | COPY_DST })
  const peak = device.createBuffer({ size: 4, usage: STORAGE | COPY_DST })
  device.queue.writeBuffer(points, 0, visits)

  const bind = (pipeline: GPUComputePipeline | GPURenderPipeline, buffers: Record<number, GPUBuffer>) =>
    device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: Object.entries(buffers).map(([binding, buffer]) => ({ binding: Number(binding), resource: { buffer } })),
    })
  const splatGroup = bind(splat, { 0: uniforms, 1: points, 2: grid })
  const peakGroup = bind(findPeak, { 2: grid, 3: peak })
  const drawGroup = bind(draw, { 0: uniforms, 4: grid, 5: peak })

  return {
    async render(hour) {
      const data = new ArrayBuffer(64)
      new Uint32Array(data, 0, 2).set([GRID_WIDTH, GRID_HEIGHT])
      const { back, low, high } = ramp()
      new Float32Array(data, 8).set([hour, RADIUS, ...low, ...high, ...back])
      device.queue.writeBuffer(uniforms, 0, data)

      const encoder = device.createCommandEncoder()
      encoder.clearBuffer(grid)
      encoder.clearBuffer(peak)
      const compute = encoder.beginComputePass()
      compute.setPipeline(splat)
      compute.setBindGroup(0, splatGroup)
      compute.dispatchWorkgroups(Math.ceil(visits.length / 4 / 128))
      compute.setPipeline(findPeak)
      compute.setBindGroup(0, peakGroup)
      compute.dispatchWorkgroups(Math.ceil(cells / 128))
      compute.end()
      const pass = encoder.beginRenderPass({
        colorAttachments: [{ view: context.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store' }],
      })
      pass.setPipeline(draw)
      pass.setBindGroup(0, drawGroup)
      pass.draw(3)
      pass.end()
      device.queue.submit([encoder.finish()])
      const submitted = performance.now()
      await device.queue.onSubmittedWorkDone()
      return { submitted }
    },
    destroy() {
      for (const buffer of [uniforms, points, grid, peak]) buffer.destroy()
      context.unconfigure()
    },
  }
}
