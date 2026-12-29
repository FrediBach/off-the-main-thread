import type { SlideMeta } from '@/lib/bench/types'
import { formatNumber } from '@/lib/format'

export const meta: SlideMeta = {
  id: 'autosave',
  chapter: 'Main thread',
  title: 'Autosave makes the whiteboard stutter',
  agent: {
    title: 'Save small changes, later',
    prompt: 'Look for `localStorage.setItem` and `JSON.stringify` in handlers for typing, dragging or scrolling, and in store plugins that persist state on each change. Both block the main thread and grow with the size of the state. Save after a pause of about 300 ms and at once on `visibilitychange`, when the page becomes hidden. Use 100 KB as a starting point for testing IndexedDB against localStorage. Write only changed items. Snapshot revisions and keep them pending until the transaction commits. Clear only those revisions, retain newer edits and offer retry on abort. Migrate what users have already stored, handle a full disk, and show when the last save succeeded.',
  },
  params: [{
    id: 'kilobytes', label: 'Size of the drawing', initial: 4000,
    options: [500, 2000, 4000].map((value) => ({ value, label: `${formatNumber(value / 1000)} MB drawing` })),
  }],
  metrics: [
    { key: 'work', label: 'Work per move', unit: 'ms', better: 'lower' },
    { key: 'slowest', label: 'Slowest move', unit: 'ms', better: 'lower' },
    { key: 'written', label: 'Data written', unit: 'KB', better: 'lower' },
    { key: 'savedAfter', label: 'Last move to saved', unit: 'ms', better: 'lower' },
  ],
}
