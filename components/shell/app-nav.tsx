'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Award, Bell, BookOpen, Building2, CalendarDays, FileText, HeartHandshake, Home, School, ScrollText, UserRound, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { NavItem } from '@/lib/navigation'

const ICONS = {
  home: Home,
  schools: Building2,
  school: School,
  users: Users,
  audit: ScrollText,
  bell: Bell,
  user: UserRound,
  family: HeartHandshake,
  library: BookOpen,
  calendar: CalendarDays,
  trophy: Award,
  file: FileText,
}

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function BottomNav({ items, unread }: { items: NavItem[]; unread: number }) {
  const pathname = usePathname()
  return (
    <nav
      aria-label="Navegação principal"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="flex gap-1 overflow-x-auto px-2 py-1">
        {items.map((item) => {
          const Icon = ICONS[item.icon]
          const active = isActive(pathname, item.href)
          return (
            <li key={item.href} className="min-w-[4.5rem] shrink-0 flex-1">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-2 text-[11px] font-medium transition-colors',
                  active ? 'bg-primary/8 font-semibold text-primary' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
                {item.icon === 'bell' && unread > 0 ? (
                  <span className="absolute top-1.5 right-3 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                    {unread}
                    <span className="sr-only"> avisos não lidos</span>
                  </span>
                ) : null}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

export function SideNav({ items, unread }: { items: NavItem[]; unread: number }) {
  const pathname = usePathname()
  return (
    <nav aria-label="Navegação principal" className="hidden overflow-y-auto md:block">
      <ul className="flex flex-col gap-0.5">
        {items.map((item) => {
          const Icon = ICONS[item.icon]
          const active = isActive(pathname, item.href)
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-10 items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors',
                  active
                    ? 'bg-primary text-primary-foreground font-semibold shadow-xs'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <Icon className={cn('size-4 shrink-0', active ? 'text-primary-foreground' : 'text-muted-foreground')} aria-hidden="true" />
                <span className="flex-1 truncate">{item.label}</span>
                {item.icon === 'bell' && unread > 0 ? (
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[11px] font-semibold',
                      active ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-primary/10 text-primary',
                    )}
                  >
                    {unread}
                  </span>
                ) : null}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
