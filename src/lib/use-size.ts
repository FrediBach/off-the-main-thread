import { useCallback, useState } from 'react'

/** Tracks an element's content width. */
export function useWidth(): [(node: HTMLElement | null) => (() => void) | void, number] {
  const [width, setWidth] = useState(0)
  const ref = useCallback((node: HTMLElement | null) => {
    if (!node) return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}

/** Matches a canvas's backing store to its displayed size. Returns the size in device pixels. */
export function fitCanvas(canvas: HTMLCanvasElement, maxRatio = 2): { width: number; height: number; ratio: number } {
  const ratio = Math.min(devicePixelRatio, maxRatio)
  const width = Math.max(1, Math.round(canvas.clientWidth * ratio))
  const height = Math.max(1, Math.round(canvas.clientHeight * ratio))
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  return { width, height, ratio }
}
