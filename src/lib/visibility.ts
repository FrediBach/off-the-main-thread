/** Report actual visibility and release both subscriptions together. */
export function watchVisibility(element: Element, update: (active: boolean) => void, root: Element | null = null) {
  let visible = false
  let disposed = false
  const refresh = () => update(visible && !document.hidden)
  const observer = new IntersectionObserver(([entry]) => {
    if (disposed) return
    visible = entry.isIntersecting
    refresh()
  }, { root })
  observer.observe(element)
  document.addEventListener('visibilitychange', refresh)
  return () => {
    disposed = true
    observer.disconnect()
    document.removeEventListener('visibilitychange', refresh)
  }
}
