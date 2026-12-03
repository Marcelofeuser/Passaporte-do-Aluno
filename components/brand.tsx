import Link from 'next/link'
import { cn } from '@/lib/utils'

export function Brand({ href = '/', className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn('group flex min-h-10 items-center gap-2.5 font-semibold tracking-tight', className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/favicon.svg"
        alt=""
        width={32}
        height={32}
        aria-hidden="true"
        className="size-8 shrink-0 drop-shadow-xs transition-transform group-hover:scale-105"
      />
      <span className="font-bold tracking-tight text-foreground">Passaporte do Aluno</span>
    </Link>
  )
}
