import { useState } from 'react'

/** An explicit benchmark run plays the example only for the duration of the run. */
export function usePlayback(running: boolean) {
  const [play, setPlay] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches)
  return { playing: running || play, toggle: () => setPlay(!play) }
}
