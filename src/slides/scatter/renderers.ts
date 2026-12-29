import { rgba } from '@/lib/gpu'
import { themeColor } from '@/lib/theme'
import { fitCanvas } from '@/lib/use-size'
import { type View, scatterShader } from './points'

export interface ScatterRenderer {
  render(view: View): void
  destroy(): void
}

const DOT = 1.5
const ALPHA = 0.35

export function createCanvasScatter(canvas: HTMLCanvasElement, points: Float32Array): ScatterRenderer {
  const context = canvas.getContext('2d')!
  return {
    render({ x, y, zoom }) {
      const { width, height, ratio } = fitCanvas(canvas)
      const dot = DOT * ratio
      context.clearRect(0, 0, width, height)
      context.fillStyle = themeColor('foreground')
      context.globalAlpha = ALPHA
      for (let i = 0; i < points.length; i += 2) {
        const px = (points[i] - x) * zoom
        const py = (points[i + 1] - y) * zoom
        if (px < 0 || px > 1 || py < 0 || py > 1) continue
        context.fillRect(px * width, height - py * height, dot, dot)
      }
    },
    destroy() {},
  }
}

export function createGpuScatter(canvas: HTMLCanvasElement, points: Float32Array<ArrayBuffer>, device: GPUDevice): ScatterRenderer {
  const context = canvas.getContext('webgpu')!
  const format = navigator.gpu.getPreferredCanvasFormat()
  context.configure({ device, format, alphaMode: 'premultiplied' })
  const module = device.createShaderModule({ code: scatterShader })
  const over: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }
  const pipeline = device.createRenderPipeline({
    layout: 'auto',
    vertex: {
      module,
      entryPoint: 'vs',
      buffers: [{ arrayStride: 8, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] }],
    },
    fragment: { module, entryPoint: 'fs', targets: [{ format, blend: { color: over, alpha: over } }] },
    primitive: { topology: 'triangle-strip' },
  })
  const vertices = device.createBuffer({ size: points.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST })
  device.queue.writeBuffer(vertices, 0, points)
  const uniforms = device.createBuffer({ size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
  const group = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: uniforms } }],
  })

  return {
    render({ x, y, zoom }) {
      const { width, height, ratio } = fitCanvas(canvas)
      const dot = DOT * ratio
      const [r, g, b] = rgba(themeColor('foreground'))
      const colour = [r * ALPHA, g * ALPHA, b * ALPHA, ALPHA]
      device.queue.writeBuffer(uniforms, 0, new Float32Array([x, y, zoom, 0, width, height, dot, dot, ...colour]))
      const encoder = device.createCommandEncoder()
      const pass = encoder.beginRenderPass({
        colorAttachments: [{ view: context.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }],
      })
      pass.setPipeline(pipeline)
      pass.setBindGroup(0, group)
      pass.setVertexBuffer(0, vertices)
      pass.draw(4, points.length / 2)
      pass.end()
      device.queue.submit([encoder.finish()])
    },
    destroy() {
      vertices.destroy()
      uniforms.destroy()
      context.unconfigure()
    },
  }
}
