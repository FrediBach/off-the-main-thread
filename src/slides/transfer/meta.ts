import type { SlideMeta } from '@/lib/bench/types'

export const meta: SlideMeta = {
  id: 'transferables',
  chapter: 'Web Workers',
  title: 'Sending a photo to a worker is the slow part',
  agent: {
    title: 'Transfer large buffers',
    prompt: 'Check every `postMessage` call that sends an `ArrayBuffer`, a typed array or an `ImageBitmap`, in both directions. Transfer large ArrayBuffers or ImageBitmaps directly. For a typed array, send the view in the message and transfer its backing `ArrayBuffer` with `worker.postMessage({ pixels }, [pixels.buffer])`. If other views still need the buffer, copy the required range into an owned buffer first. The sender’s buffer is empty afterwards: make sure nothing reads it, and have the worker transfer it back if the page still needs it. Take care with a typed array that views part of a larger buffer, because the whole buffer is transferred.',
  },
  params: [{
    id: 'megapixels', label: 'Photo size', initial: 24,
    options: [12, 24, 48].map((value) => ({ value, label: `${value} megapixels` })),
  }],
  metrics: [
    { key: 'copying', label: 'Main thread messaging', unit: 'ms', better: 'lower' },
    { key: 'roundTrip', label: 'Median round trip', unit: 'ms', better: 'lower' },
    { key: 'longestFrame', label: 'Longest frame', unit: 'ms', better: 'lower' },
    { key: 'copied', label: 'Data copied', unit: 'MB', better: 'lower' },
  ],
}
