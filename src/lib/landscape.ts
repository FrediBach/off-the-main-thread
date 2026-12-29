import { createRandom } from './random'

function hsl(h: number, s: number, l: number): [number, number, number] {
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))
  }
  return [f(0), f(8), f(4)]
}

/** Paints a seeded mountain scene. Stands in for decoding a real photo. */
export function paintLandscape(width: number, height: number, seed: number): Uint8ClampedArray<ArrayBuffer> {
  const random = createRandom(seed * 7919 + 13)
  const pixels = new Uint8ClampedArray(width * height * 4)
  const hue = random() * 360
  const sunX = (0.2 + random() * 0.6) * width
  const sunY = (0.15 + random() * 0.25) * height
  const sunRadius = (0.04 + random() * 0.05) * width

  const ridges = Array.from({ length: 5 }, (_, layer) => {
    const base = 0.42 + layer * 0.12
    const waves = Array.from({ length: 7 }, (_, octave) => ({
      frequency: (1.2 + random()) * 1.9 ** octave,
      phase: random() * Math.PI * 2,
      amplitude: (0.075 - layer * 0.006) / 1.75 ** octave,
    }))
    const line = new Float32Array(width)
    for (let x = 0; x < width; x++) {
      let y = base
      for (const wave of waves) y += Math.sin((x / width) * wave.frequency * 6.283 + wave.phase) * wave.amplitude
      line[x] = y * height
    }
    return { line, colour: hsl((hue + 200 + layer * 9) % 360, 0.28 + layer * 0.05, 0.62 - layer * 0.12) }
  })

  const top = hsl((hue + 190) % 360, 0.45, 0.62)
  const horizon = hsl((hue + 20) % 360, 0.75, 0.84)
  const colour = [0, 0, 0]
  for (let y = 0; y < height; y++) {
    const t = Math.min(1, y / (height * 0.6))
    for (let x = 0; x < width; x++) {
      const distance = Math.hypot(x - sunX, y - sunY)
      const glow = distance < sunRadius ? 0.9 : 0.5 * Math.exp((sunRadius - distance) / (sunRadius * 2.5))
      for (let c = 0; c < 3; c++) {
        const sky = top[c] + (horizon[c] - top[c]) * t
        colour[c] = sky + (255 - sky) * glow
      }
      for (const ridge of ridges) {
        const depth = y - ridge.line[x]
        if (depth <= 0) continue
        const cover = Math.min(1, depth)
        const haze = Math.min(1, depth / (height * 0.25)) * 26
        for (let c = 0; c < 3; c++) colour[c] += (ridge.colour[c] - haze + 13 - colour[c]) * cover
      }
      const grain = (random() - 0.5) * 7
      const i = (y * width + x) * 4
      pixels[i] = colour[0] + grain
      pixels[i + 1] = colour[1] + grain
      pixels[i + 2] = colour[2] + grain
      pixels[i + 3] = 255
    }
  }
  return pixels
}
