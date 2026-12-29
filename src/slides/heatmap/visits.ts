import { createRandom, gaussian } from '@/lib/random'

export const GRID_WIDTH = 480
export const GRID_HEIGHT = 240
export const RADIUS = 12
export const OPENING = 9
export const CLOSING = 20
const HOUR_SIGMA = 0.6

export interface Shop {
  name: string
  x: number
  y: number
  width: number
  height: number
  /** Share of visits and the hour they peak. */
  pull: number
  peak: number
}

// Two rows of shops along a mall corridor, in grid units.
export const SHOPS: Shop[] = [
  { name: 'Café', x: 8, y: 8, width: 84, height: 88, pull: 1.6, peak: 10 },
  { name: 'Books', x: 96, y: 8, width: 92, height: 88, pull: 0.8, peak: 15 },
  { name: 'Grocery', x: 192, y: 8, width: 148, height: 88, pull: 2.6, peak: 18 },
  { name: 'Pharmacy', x: 344, y: 8, width: 128, height: 88, pull: 0.9, peak: 13 },
  { name: 'Shoes', x: 8, y: 144, width: 104, height: 88, pull: 0.8, peak: 16 },
  { name: 'Food court', x: 116, y: 144, width: 168, height: 88, pull: 3, peak: 12.5 },
  { name: 'Electronics', x: 288, y: 144, width: 104, height: 88, pull: 1.3, peak: 17 },
  { name: 'Toys', x: 396, y: 144, width: 76, height: 88, pull: 0.7, peak: 14 },
]

/** Packed as x, y, hour, unused: one vec4f per visit on the GPU. */
export function createVisits(count: number): Float32Array<ArrayBuffer> {
  const random = createRandom(count)
  const visits = new Float32Array(count * 4)
  const totalPull = SHOPS.reduce((sum, shop) => sum + shop.pull, 0)
  for (let i = 0; i < count; i++) {
    let x: number, y: number, hour: number
    if (random() < 0.25) {
      x = random() * GRID_WIDTH
      y = GRID_HEIGHT / 2 + gaussian(random) * 9
      hour = 14.5 + gaussian(random) * 3
    } else {
      let ticket = random() * totalPull
      const shop = SHOPS.find((s) => (ticket -= s.pull) <= 0) ?? SHOPS[0]
      x = shop.x + shop.width * Math.min(1, Math.max(0, 0.5 + gaussian(random) * 0.2))
      y = shop.y + shop.height * Math.min(1, Math.max(0, 0.5 + gaussian(random) * 0.2))
      hour = shop.peak + gaussian(random) * 1.8
    }
    visits[i * 4] = x
    visits[i * 4 + 1] = y
    visits[i * 4 + 2] = Math.min(CLOSING, Math.max(OPENING, hour))
  }
  return visits
}

/** Adds a soft disc to the grid for every visit near `hour`. Returns the peak density. */
export function splatDensity(visits: Float32Array, hour: number, grid: Float32Array): number {
  grid.fill(0)
  for (let i = 0; i < visits.length; i += 4) {
    const dh = (visits[i + 2] - hour) / HOUR_SIGMA
    const weight = Math.exp(-0.5 * dh * dh)
    if (weight < 0.02) continue
    const px = visits[i]
    const py = visits[i + 1]
    const x0 = Math.max(0, Math.ceil(px - RADIUS))
    const x1 = Math.min(GRID_WIDTH - 1, Math.floor(px + RADIUS))
    const y0 = Math.max(0, Math.ceil(py - RADIUS))
    const y1 = Math.min(GRID_HEIGHT - 1, Math.floor(py + RADIUS))
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d2 = ((x - px) ** 2 + (y - py) ** 2) / (RADIUS * RADIUS)
        if (d2 < 1) grid[y * GRID_WIDTH + x] += weight * (1 - d2) * (1 - d2)
      }
    }
  }
  let peak = 0
  for (const value of grid) peak = Math.max(peak, value)
  return peak
}

export const heatmapShader = /* wgsl */ `
struct Uniforms { size: vec2u, hour: f32, radius: f32, low: vec4f, high: vec4f, back: vec4f }

@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var<storage, read> visits: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> grid: array<atomic<u32>>;
@group(0) @binding(3) var<storage, read_write> peak: atomic<u32>;

@compute @workgroup_size(128)
fn splat(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= arrayLength(&visits)) { return; }
  let visit = visits[id.x];
  let dh = (visit.z - u.hour) / ${HOUR_SIGMA};
  let weight = exp(-0.5 * dh * dh);
  if (weight < 0.02) { return; }
  let lo = max(vec2i(0), vec2i(ceil(visit.xy - u.radius)));
  let hi = min(vec2i(u.size) - 1, vec2i(floor(visit.xy + u.radius)));
  for (var y = lo.y; y <= hi.y; y++) {
    for (var x = lo.x; x <= hi.x; x++) {
      let d = (vec2f(f32(x), f32(y)) - visit.xy) / u.radius;
      let d2 = dot(d, d);
      if (d2 < 1.0) {
        // Atomics are integers only, so store density as fixed point.
        let value = u32(weight * (1.0 - d2) * (1.0 - d2) * 256.0);
        atomicAdd(&grid[u32(y) * u.size.x + u32(x)], value);
      }
    }
  }
}

@compute @workgroup_size(128)
fn findPeak(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= arrayLength(&grid)) { return; }
  atomicMax(&peak, atomicLoad(&grid[id.x]));
}

@group(0) @binding(4) var<storage, read> gridView: array<u32>;
@group(0) @binding(5) var<storage, read> peakView: u32;

@vertex
fn fullscreen(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0, 0.0, 1.0);
}

@fragment
fn shade(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let cell = vec2u(position.xy);
  let t = f32(gridView[cell.y * u.size.x + cell.x]) / f32(max(peakView, 1u));
  return mix(mix(u.back, u.low, min(t * 3.0, 1.0)), u.high, max(0.0, t * 1.5 - 0.5));
}
`
