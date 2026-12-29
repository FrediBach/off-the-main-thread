import { useSyncExternalStore } from 'react'

const listeners = new Set<() => void>()
const isDark = () => document.documentElement.classList.contains('dark')
let colors: Record<string, string> = {}

export function toggleTheme() {
  const dark = document.documentElement.classList.toggle('dark')
  localStorage.setItem('theme', dark ? 'dark' : 'light')
  colors = {}
  listeners.forEach((listener) => listener())
}

export const useIsDark = () =>
  useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }, isDark)

/** Resolves a colour for canvas drawing. All canvases sit on a display, so these are the display's tokens. Cached until the theme changes. */
export const themeColor = (token: string) =>
  (colors[token] ??= getComputedStyle(document.documentElement).getPropertyValue(`--display-${token}`).trim())
