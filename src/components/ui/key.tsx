import { Button } from '@base-ui/react/button'
import { Toggle } from '@base-ui/react/toggle'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

const cap = 'grid size-11 shrink-0 place-content-center rounded-full text-[0.95rem] leading-none font-semibold outline-offset-3 outline-(--focus) group-focus-visible:outline-2 [&_svg]:size-4.5'
const whole = 'group inline-flex shrink-0 items-center gap-2.5 text-sm whitespace-nowrap outline-none! select-none active:translate-y-px disabled:pointer-events-none disabled:opacity-55'

type Props<T> = Omit<T, 'className' | 'children'> & {
  /** Printed on the key: its shortcut, a value or an icon. */
  label: ReactNode
  /** Printed next to the key. */
  children?: ReactNode
  className?: string
}

/** A round key with its name printed beside it. */
export function Key({ label, children, className, start, ...props }: Props<Button.Props> & { start?: boolean }) {
  return (
    <Button className={cn(whole, className)} {...props}>
      <span className={cn(cap, start ? 'key-start' : 'key')}>{label}</span>
      {children}
    </Button>
  )
}

/** One key of a pair in a `ToggleGroup`. The selected one stays down, with its lamp lit. */
export function ToggleKey({ label, children, className, ...props }: Props<Toggle.Props>) {
  return (
    <Toggle className={cn(whole, 'aria-pressed:font-semibold', className)} {...props}>
      <span className={cn(cap, 'key group-aria-pressed:key-on')}>
        {label}
        <span className="absolute bottom-1.5 left-1/2 hidden size-1.25 -translate-x-1/2 rounded-full bg-(--key-on-lamp) group-aria-pressed:block" />
      </span>
      {children}
    </Toggle>
  )
}
