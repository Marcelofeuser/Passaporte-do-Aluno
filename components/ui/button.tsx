import { cn } from '@/lib/utils'

const variants = {
  primary:
    'bg-linear-to-b from-primary to-[oklch(0.22_0.075_256)] text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_2px_6px_-1px_rgba(15,23,42,0.28),0_1px_2px_rgba(15,23,42,0.18)] hover:brightness-110 active:translate-y-px',
  secondary:
    'bg-linear-to-b from-secondary to-[oklch(0.91_0.012_252)] text-secondary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_1px_2px_rgba(15,23,42,0.06)] hover:brightness-98',
  outline:
    'border border-border bg-linear-to-b from-card to-[oklch(0.985_0.004_252)] text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_1px_2px_rgba(15,23,42,0.06)] hover:bg-muted',
  ghost:
    'text-muted-foreground hover:bg-muted hover:text-foreground',
  destructive:
    'bg-linear-to-b from-destructive to-[oklch(0.45_0.19_25)] text-destructive-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_2px_6px_-1px_rgba(153,27,27,0.28)] hover:brightness-105 active:translate-y-px',
} as const

const sizes = {
  md: 'h-10 px-4 text-sm',
  sm: 'h-9 px-3 text-xs',
  icon: 'size-10',
} as const

export type ButtonVariant = keyof typeof variants

export function buttonClasses(variant: ButtonVariant = 'primary', size: keyof typeof sizes = 'md') {
  return cn(
    'inline-flex select-none items-center justify-center gap-2 rounded-lg font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4',
    variants[variant],
    sizes[size],
  )
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  ...props
}: React.ComponentProps<'button'> & { variant?: ButtonVariant; size?: keyof typeof sizes }) {
  return <button className={cn(buttonClasses(variant, size), className)} {...props} />
}
