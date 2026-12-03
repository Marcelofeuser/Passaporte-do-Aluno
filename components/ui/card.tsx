import { Inbox } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Card({
  title,
  description,
  action,
  className,
  children,
  ...props
}: React.ComponentProps<'section'> & {
  title?: string
  description?: string
  action?: React.ReactNode
}) {
  return (
    <section
      className={cn(
        'rounded-xl border border-border bg-card text-card-foreground shadow-soft',
        className,
      )}
      {...props}
    >
      {title ? <CardHeader title={title} description={description} action={action} /> : null}
      {children}
    </section>
  )
}

export function CardHeader({
  title,
  description,
  action,
}: {
  title: string
  description?: string
  action?: React.ReactNode
}) {
  return (
    <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-base font-semibold tracking-tight text-balance">{title}</h2>
        {description ? (
          <p className="text-sm leading-relaxed text-muted-foreground text-pretty">{description}</p>
        ) : null}
      </div>
      {action}
    </header>
  )
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <div className="mb-1 flex size-11 items-center justify-center rounded-xl border border-border bg-muted text-muted-foreground">
        <Inbox className="size-5" aria-hidden="true" />
      </div>
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <p className="max-w-sm text-sm leading-relaxed text-muted-foreground text-pretty">{description}</p>
    </div>
  )
}

export function RoleStamp({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex w-fit items-center rounded-md border border-primary/20 bg-primary/8 px-2.5 py-0.5 font-mono text-[11px] font-semibold tracking-wider text-primary uppercase',
        className,
      )}
    >
      {children}
    </span>
  )
}

export function PageTitle({ title, description }: { title: string; description?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <h1 className="text-2xl font-bold tracking-tight text-balance">{title}</h1>
      {description ? (
        <p className="text-sm leading-relaxed text-muted-foreground text-pretty">{description}</p>
      ) : null}
    </div>
  )
}
