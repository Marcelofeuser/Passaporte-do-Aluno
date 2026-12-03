import { ShieldCheck } from 'lucide-react'
import { Brand } from '@/components/brand'

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="border-b border-border bg-card/80 px-5 py-3.5 backdrop-blur">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between">
          <Brand />
          <span className="hidden items-center gap-1.5 text-xs font-medium text-muted-foreground sm:inline-flex">
            <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
            Ambiente institucional protegido
          </span>
        </div>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 py-10 md:items-center">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-soft md:p-8">
          <div className="mb-5 flex items-center gap-2 border-b border-border pb-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
            Acesso Institucional
          </div>
          {children}
        </div>
      </main>
    </div>
  )
}
