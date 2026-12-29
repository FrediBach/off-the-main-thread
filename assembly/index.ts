// AssemblyScript: TypeScript syntax, compiled to WebAssembly.
// The host lays out memory itself, starting at heapBase().

export function heapBase(): usize {
  return (__heap_base + 15) & ~15
}

/**
 * Separable blur on RGBA pixels, one f32x4 per pixel.
 *   src, dst  w * h * 4 bytes
 *   row       (w + 2 * radius) * 16 bytes of scratch
 *   tmp       w * h * 16 bytes of scratch
 *   weights   (2 * radius + 1) f32
 */
export function blur(
  src: usize, dst: usize, row: usize, tmp: usize, weights: usize,
  w: i32, h: i32, radius: i32,
): void {
  const taps = 2 * radius + 1
  const stride = <usize>w << 4

  for (let y = 0; y < h; y++) {
    const line = src + ((<usize>y * w) << 2)
    // Widen this row to floats, repeating the edge pixels on both sides.
    for (let x = -radius; x < w + radius; x++) {
      const sx = x < 0 ? 0 : x >= w ? w - 1 : x
      const bytes = v128.load32_zero(line + (<usize>sx << 2))
      const wide = i32x4.extend_low_i16x8_u(i16x8.extend_low_i8x16_u(bytes))
      v128.store(row + (<usize>(x + radius) << 4), f32x4.convert_i32x4_u(wide))
    }
    const out = tmp + <usize>y * stride
    for (let x = 0; x < w; x++) {
      let sum = f32x4.splat(0)
      const start = row + (<usize>x << 4)
      for (let k = 0; k < taps; k++) {
        const weight = v128.load32_splat(weights + (<usize>k << 2))
        sum = f32x4.add(sum, f32x4.mul(v128.load(start + (<usize>k << 4)), weight))
      }
      v128.store(out + (<usize>x << 4), sum)
    }
  }

  for (let y = 0; y < h; y++) {
    memory.fill(row, 0, stride)
    for (let k = 0; k < taps; k++) {
      const sy = y + k - radius
      const line = tmp + <usize>(sy < 0 ? 0 : sy >= h ? h - 1 : sy) * stride
      const weight = v128.load32_splat(weights + (<usize>k << 2))
      for (let x: usize = 0; x < stride; x += 16) {
        v128.store(row + x, f32x4.add(v128.load(row + x), f32x4.mul(v128.load(line + x), weight)))
      }
    }
    const out = dst + ((<usize>y * w) << 2)
    for (let x = 0; x < w; x++) {
      const rounded = i32x4.trunc_sat_f32x4_u(f32x4.add(v128.load(row + (<usize>x << 4)), f32x4.splat(0.5)))
      const narrow = i16x8.narrow_i32x4_u(rounded, rounded)
      v128.store32_lane(out + (<usize>x << 2), i8x16.narrow_i16x8_u(narrow, narrow), 0)
    }
  }
}

/** Dot product of `query` with each of `count` rows. `dims` must be a multiple of 16. */
export function dotAll(query: usize, matrix: usize, scores: usize, count: i32, dims: i32): void {
  const bytes = <usize>dims << 2
  for (let i = 0; i < count; i++) {
    const row = matrix + <usize>i * bytes
    let a = f32x4.splat(0)
    let b = f32x4.splat(0)
    let c = f32x4.splat(0)
    let d = f32x4.splat(0)
    for (let o: usize = 0; o < bytes; o += 64) {
      a = f32x4.add(a, f32x4.mul(v128.load(query + o), v128.load(row + o)))
      b = f32x4.add(b, f32x4.mul(v128.load(query + o, 16), v128.load(row + o, 16)))
      c = f32x4.add(c, f32x4.mul(v128.load(query + o, 32), v128.load(row + o, 32)))
      d = f32x4.add(d, f32x4.mul(v128.load(query + o, 48), v128.load(row + o, 48)))
    }
    const sum = f32x4.add(f32x4.add(a, b), f32x4.add(c, d))
    store<f32>(
      scores + (<usize>i << 2),
      f32x4.extract_lane(sum, 0) + f32x4.extract_lane(sum, 1) + f32x4.extract_lane(sum, 2) + f32x4.extract_lane(sum, 3),
    )
  }
}

/** Checks one EAN-13 barcode, given as 13 ASCII digits. */
export function isValidEan(code: usize): bool {
  let sum = 0
  for (let i = 0; i < 13; i++) {
    const digit = <i32>load<u8>(code + i) - 48
    if (<u32>digit > 9) return false
    sum += i & 1 ? digit * 3 : digit
  }
  return sum % 10 == 0
}

/** Checks `count` barcodes stored every `stride` bytes. Writes one byte each and returns how many are invalid. */
export function checkEans(codes: usize, stride: i32, out: usize, count: i32): i32 {
  let invalid = 0
  for (let i = 0; i < count; i++) {
    const valid = isValidEan(codes + <usize>i * stride)
    store<u8>(out + i, !valid)
    invalid += i32(!valid)
  }
  return invalid
}
