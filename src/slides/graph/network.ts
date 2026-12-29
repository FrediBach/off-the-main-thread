import { createRandom } from '@/lib/random'

export interface Network {
  count: number
  /** Pairs of node indices. */
  edges: Uint32Array<ArrayBuffer>
  /** Neighbours of node i are neighbours[offsets[i]] up to neighbours[offsets[i + 1]]. */
  offsets: Uint32Array<ArrayBuffer>
  neighbours: Uint32Array<ArrayBuffer>
}

const TEAM_SIZE = 70

/** Modules grouped into packages. Most depend on something in their own package, some on another one. */
export function createNetwork(count: number): Network {
  const random = createRandom(count)
  const pairs: number[] = []
  for (let i = 1; i < count; i++) {
    const inTeam = i % TEAM_SIZE
    const hub = i - inTeam
    if (inTeam === 0) {
      pairs.push(i, Math.floor(random() ** 2 * (i / TEAM_SIZE)) * TEAM_SIZE)
      continue
    }
    // Squaring favours early members, which turns them into small hubs.
    pairs.push(i, hub + Math.floor(random() ** 2 * inTeam))
    if (random() < 0.12) pairs.push(i, hub + Math.floor(random() * inTeam))
  }
  const edges = Uint32Array.from(pairs)
  const offsets = new Uint32Array(count + 1)
  for (const node of edges) offsets[node + 1]++
  for (let i = 0; i < count; i++) offsets[i + 1] += offsets[i]
  const next = offsets.slice()
  const neighbours = new Uint32Array(edges.length)
  for (let e = 0; e < edges.length; e += 2) {
    neighbours[next[edges[e]]++] = edges[e + 1]
    neighbours[next[edges[e + 1]]++] = edges[e]
  }
  return { count, edges, offsets, neighbours }
}

/** x, y, velocity x, velocity y for each node, starting from a random cloud. */
export function createNodes(count: number): Float32Array<ArrayBuffer> {
  const random = createRandom(count + 1)
  const nodes = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    nodes[i * 4] = (random() - 0.5) * 5
    nodes[i * 4 + 1] = (random() - 0.5) * 1.8
  }
  return nodes
}

// Shared by the JavaScript and the WGSL version.
export const REPULSION = 0.3
export const SOFTENING = 0.0001
/** Beyond this distance the repulsion fades out, so packages keep apart without exploding. */
export const REACH_SQUARED = 0.16
export const SPRING = 0.6
export const GRAVITY = 0.002
/** Outside this box, nodes are pulled back gently. */
export const BOX_X = 2.3
export const BOX_Y = 0.75
export const WALL = 0.08
export const DAMPING = 0.75

/** Movement cools down, so the layout comes to rest. */
export const heatAt = (step: number) => Math.max(0.05, 0.98 ** step)

const clamp = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value))

/** One step of the simulation. Handles each pair once, applying the force to both nodes. */
export function stepOnCpu(nodes: Float32Array, forces: Float32Array, { count, offsets, neighbours }: Network, heat: number) {
  const push = REPULSION / count
  forces.fill(0)
  for (let i = 0; i < count; i++) {
    const x = nodes[i * 4]
    const y = nodes[i * 4 + 1]
    let fx = 0
    let fy = 0
    for (let j = i + 1; j < count; j++) {
      const dx = x - nodes[j * 4]
      const dy = y - nodes[j * 4 + 1]
      const d2 = dx * dx + dy * dy
      const force = push / ((d2 + SOFTENING) * (1 + d2 / REACH_SQUARED))
      fx += dx * force
      fy += dy * force
      forces[j * 2] -= dx * force
      forces[j * 2 + 1] -= dy * force
    }
    let pullX = 0
    let pullY = 0
    const links = offsets[i + 1] - offsets[i]
    for (let k = offsets[i]; k < offsets[i + 1]; k++) {
      pullX += nodes[neighbours[k] * 4] - x
      pullY += nodes[neighbours[k] * 4 + 1] - y
    }
    const spring = links > 0 ? SPRING / links : 0
    forces[i * 2] += fx + pullX * spring - x * GRAVITY + (clamp(x, BOX_X) - x) * WALL
    forces[i * 2 + 1] += fy + pullY * spring - y * GRAVITY + (clamp(y, BOX_Y) - y) * WALL
  }
  for (let i = 0; i < count; i++) {
    const vx = (nodes[i * 4 + 2] + forces[i * 2] * heat) * DAMPING
    const vy = (nodes[i * 4 + 3] + forces[i * 2 + 1] * heat) * DAMPING
    nodes[i * 4] += vx
    nodes[i * 4 + 1] += vy
    nodes[i * 4 + 2] = vx
    nodes[i * 4 + 3] = vy
  }
}

/** Half the visible height, in simulation units. */
export const VIEW = 1.25

export const graphShader = /* wgsl */ `
struct Step { count: u32, heat: f32 }

@group(0) @binding(0) var<uniform> u: Step;
@group(0) @binding(1) var<storage, read> nodes: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> moved: array<vec4f>;
@group(0) @binding(3) var<storage, read> offsets: array<u32>;
@group(0) @binding(4) var<storage, read> neighbours: array<u32>;

@compute @workgroup_size(64)
fn step(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= u.count) { return; }
  let node = nodes[i];
  var push = vec2f(0.0);
  for (var j = 0u; j < u.count; j++) {
    let d = node.xy - nodes[j].xy;
    let d2 = dot(d, d);
    push += d / ((d2 + ${SOFTENING}) * (1.0 + d2 / ${REACH_SQUARED}));
  }
  var pull = vec2f(0.0);
  for (var k = offsets[i]; k < offsets[i + 1]; k++) {
    pull += nodes[neighbours[k]].xy - node.xy;
  }
  let links = f32(max(offsets[i + 1] - offsets[i], 1u));
  let box = vec2f(${BOX_X}, ${BOX_Y});
  let wall = (clamp(node.xy, -box, box) - node.xy) * ${WALL};
  let force = push * ${REPULSION} / f32(u.count) + pull * ${SPRING} / links - node.xy * ${GRAVITY} + wall;
  let velocity = (node.zw + force * u.heat) * ${DAMPING};
  moved[i] = vec4f(node.xy + velocity, velocity);
}

struct View { scale: vec2f, dot: vec2f, line: vec4f, fill: vec4f }

@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var<storage, read> placed: array<vec4f>;
@group(0) @binding(2) var<storage, read> edges: array<u32>;
@group(0) @binding(3) var<storage, read> firstLink: array<u32>;

@vertex
fn lineVertex(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(placed[edges[i]].xy * view.scale, 0.0, 1.0);
}

@fragment
fn lineColour() -> @location(0) vec4f { return view.line; }

struct Dot { @builtin(position) position: vec4f, @location(0) corner: vec2f }

@vertex
fn dotVertex(@builtin(vertex_index) i: u32, @builtin(instance_index) node: u32) -> Dot {
  let corner = vec2f(f32(i & 1u), f32(i >> 1u)) * 2.0 - 1.0;
  let size = view.dot * sqrt(f32(firstLink[node + 1] - firstLink[node]));
  return Dot(vec4f(placed[node].xy * view.scale + corner * size, 0.0, 1.0), corner);
}

@fragment
fn dotColour(dot_: Dot) -> @location(0) vec4f {
  if (dot(dot_.corner, dot_.corner) > 1.0) { discard; }
  return view.fill;
}
`
