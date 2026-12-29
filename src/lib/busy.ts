/** Keeps the current thread busy, like a heavy render or a big JSON.parse would. */
export function block(ms: number) {
  const until = performance.now() + ms
  while (performance.now() < until);
}
