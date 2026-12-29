/** True when a key press belongs to a control rather than to the deck. */
export function isTyping(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return true
  const target = event.target as HTMLElement
  return target.closest('input, textarea, pre, select, [contenteditable], [role=combobox], [role=listbox], [role=group], [role=dialog]') !== null
}
