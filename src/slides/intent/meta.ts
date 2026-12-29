import type { SlideMeta } from '@/lib/bench/types'

export const meta: SlideMeta = {
  id: 'prepare-on-intent',
  chapter: 'Ahead of time',
  title: 'Every report opens with a short wait',
  agent: {
    title: 'Start on hover, focus or press',
    prompt: 'If a click starts slow work that only reads data, start it earlier: after the pointer has rested on the control for about 60 ms, on focus, and at the latest on `pointerdown`. Keep the promise and let the click await it, so the work never runs twice. Keep the click handler complete, because keyboards, touch and assistive technology may skip the earlier events. Cancel the delay on `pointerleave` and `blur`. Keep only one prepared result, and discard it once it is used or out of date. Never prepare anything with side effects. Report the time from click to paint together with the share of prepared work that nobody used.',
  },
  params: [{
    id: 'others', label: 'Wrong guesses', initial: 1,
    options: [
      { value: 0, label: 'Goes straight to the right row' },
      { value: 1, label: 'Rests on 1 other row first' },
      { value: 3, label: 'Rests on 3 other rows first' },
    ],
  }],
  metrics: [
    { key: 'click', label: 'Click to report', unit: 'ms', better: 'lower' },
    { key: 'slowest', label: 'Slowest click', unit: 'ms', better: 'lower' },
    { key: 'work', label: 'Work in the worker', unit: 'ms', better: 'lower' },
    { key: 'wasted', label: 'Work nobody used', unit: 'ms', better: 'lower' },
  ],
}
