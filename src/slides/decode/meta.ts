import type { SlideMeta } from '@/lib/bench/types'

export const meta: SlideMeta = {
  id: 'image-decoding',
  chapter: 'Web Workers',
  title: 'The page hangs while photo previews appear',
  agent: {
    title: 'Decode images off the main thread',
    prompt: 'If code draws photos to a canvas or reads their pixels, check whether they are decoded on the main thread. In a trace this shows up as “Image decode” next to `drawImage`. Pass the `File` or `Blob` to a worker, decode it with `ImageDecoder`, draw it at the target size on an `OffscreenCanvas` and transfer the bitmap back. Where `ImageDecoder` is missing, use `createImageBitmap` with `resizeWidth` and `resizeHeight`. Do not use that everywhere, because Firefox decodes for it on the main thread even in a worker. Keep the aspect ratio, test with a rotated phone photo, limit how many are decoded at once, and call `close()` on every frame, decoder and bitmap. If the page only displays images, remove the canvas and use `img` with `srcset` and `decoding="async"`. Use `loading="lazy"` only for offscreen images. Load the largest visible image eagerly.',
  },
  params: [{
    id: 'megapixels', label: 'Photo size', initial: 12,
    options: [3, 12, 24].map((value) => ({ value, label: `${value} megapixel photos` })),
  }],
  metrics: [
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'blocked', label: 'Excess frame time over 50 ms', unit: 'ms', better: 'lower' },
    { key: 'total', label: 'Time to all previews', unit: 'ms', better: 'lower' },
    { key: 'decoded', label: 'Image data to draw from', unit: 'MB', better: 'lower' },
  ],
}
