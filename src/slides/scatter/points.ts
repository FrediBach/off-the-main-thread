import { createRandom, gaussian } from '@/lib/random'

/** Requests over one day: x is time (0 to 1), y is response time (0 to 1, log scale). */
export function createPoints(count: number): Float32Array<ArrayBuffer> {
  const random = createRandom(count)
  const points = new Float32Array(count * 2)
  for (let i = 0; i < count; i++) {
    const x = random()
    const load = 0.5 + 0.5 * Math.sin((x - 0.3) * Math.PI * 2)
    const kind = random()
    let y: number
    if (kind < 0.62) y = 0.2 + load * 0.1 + gaussian(random) * 0.035
    else if (kind < 0.92) y = 0.45 + load * 0.16 + gaussian(random) * 0.05
    else if (kind < 0.97) y = 0.88 + gaussian(random) * 0.01
    else y = 0.25 + Math.abs((x * 24) % 1 - 0.5) * 1.1 + gaussian(random) * 0.02
    points[i * 2] = x
    points[i * 2 + 1] = Math.min(1, Math.max(0, y))
  }
  return points
}

/** Maps data to the canvas: screen = (data - origin) * zoom, in units of the canvas size. */
export interface View {
  x: number
  y: number
  zoom: number
}

export const scatterShader = /* wgsl */ `
struct Uniforms { origin: vec2f, zoom: f32, _pad: f32, size: vec2f, dot: vec2f, colour: vec4f }
@group(0) @binding(0) var<uniform> u: Uniforms;

@vertex
fn vs(@builtin(vertex_index) corner: u32, @location(0) point: vec2f) -> @builtin(position) vec4f {
  let offset = vec2f(f32(corner & 1u), f32(corner >> 1u)) * u.dot / u.size;
  let screen = (point - u.origin) * u.zoom + offset;
  return vec4f(screen.x * 2.0 - 1.0, screen.y * 2.0 - 1.0, 0.0, 1.0);
}

@fragment
fn fs() -> @location(0) vec4f { return u.colour; }
`
