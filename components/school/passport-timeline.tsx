'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  ArrowLeftRight,
  Award,
  BookOpen,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  FileText,
  GraduationCap,
  ShieldAlert,
  Sparkles,
  UserCheck,
} from 'lucide-react'
import type { PassportPeriod, PassportYear, TermNumber } from '@/lib/student-passport-queries'
import { cn } from '@/lib/utils'

type TermFilter = 'ALL' | TermNumber

function scoreTone(score: number | null) {
  if (score === null) return 'text-muted-foreground'
  if (score >= 7) return 'text-emerald-700 dark:text-emerald-400'
  if (score >= 6) return 'text-amber-700 dark:text-amber-400'
  return 'text-destructive'
}

function scoreBadgeTone(score: number | null) {
  if (score === null) return 'bg-muted text-muted-foreground'
  if (score >= 7) return 'bg-emerald-500/12 text-emerald-800'
  if (score >= 6) return 'bg-amber-500/15 text-amber-900'
  return 'bg-destructive/12 text-destructive'
}

function formatNum(value: number | null, suffix = '') {
  if (value === null) return '—'
  return `${value.toFixed(1).replace('.', ',')}${suffix}`
}

export function PassportTimeline({ periods }: { periods: PassportPeriod[] }) {
  const [openSchools, setOpenSchools] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {}
    periods.forEach((p, idx) => {
      initial[p.id] = p.current || idx === 0
    })
    return initial
  })

  const [openYears, setOpenYears] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {}
    const firstPeriod = periods[0]
    if (firstPeriod?.years[0]) {
      initial[firstPeriod.years[0].id] = true
    }
    return initial
  })

  const [termByYear, setTermByYear] = useState<Record<string, TermFilter>>({})

  const toggleSchool = (id: string) =>
    setOpenSchools((prev) => ({ ...prev, [id]: !prev[id] }))

  const toggleYear = (id: string) =>
    setOpenYears((prev) => ({ ...prev, [id]: !prev[id] }))

  const totalYears = periods.reduce((sum, p) => sum + p.summary.totalYears, 0)
  const totalAchievements = periods.reduce((sum, p) => sum + p.summary.totalAchievements, 0)
  const schoolAvgs = periods.map((p) => p.summary.averageScore).filter((v): v is number => v !== null)
  const overallAvg =
    schoolAvgs.length > 0
      ? Math.round((schoolAvgs.reduce((a, b) => a + b, 0) / schoolAvgs.length) * 10) / 10
      : null
  const schoolAtts = periods.map((p) => p.summary.attendancePct).filter((v): v is number => v !== null)
  const overallAtt =
    schoolAtts.length > 0
      ? Math.round((schoolAtts.reduce((a, b) => a + b, 0) / schoolAtts.length) * 10) / 10
      : null

  return (
    <div className="flex flex-col gap-5">
      {/* Resumo consolidado da jornada inteira */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <KpiBox icon={Building2} label="Escolas" value={String(periods.length)} tone="bg-sky/35 text-primary" />
        <KpiBox icon={CalendarDays} label="Anos letivos" value={String(totalYears)} tone="bg-mint/45 text-emerald-800" />
        <KpiBox icon={GraduationCap} label="Média global" value={formatNum(overallAvg)} tone="bg-sun/45 text-amber-900" />
        <KpiBox
          icon={Award}
          label="Freq. · Conquistas"
          value={`${overallAtt !== null ? `${Math.round(overallAtt)}%` : '—'} · ${totalAchievements}`}
          tone="bg-coral/35 text-rose-900"
        />
      </div>

      {/* Lista hierárquica por Escola */}
      <div className="flex flex-col gap-4">
        {periods.map((period) => {
          const isSchoolOpen = Boolean(openSchools[period.id])
          return (
            <section
              key={period.id}
              className="overflow-hidden rounded-3xl border border-border bg-card shadow-soft"
            >
              {/* Cabeçalho clicável da Escola */}
              <button
                type="button"
                onClick={() => toggleSchool(period.id)}
                aria-expanded={isSchoolOpen}
                className="flex w-full items-start justify-between gap-3 p-4 text-left transition-colors hover:bg-muted/40 sm:p-5"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className={cn(
                      'mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-2xl',
                      period.current ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
                    )}
                  >
                    <Building2 className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-extrabold tracking-tight sm:text-lg">
                        {period.schoolName}
                      </h3>
                      <span
                        className={cn(
                          'rounded-full px-2.5 py-0.5 text-[11px] font-bold',
                          period.current
                            ? 'bg-primary/12 text-primary'
                            : 'bg-muted text-muted-foreground',
                        )}
                      >
                        {period.current ? 'Escola atual' : 'Somente leitura'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
                      {period.yearRangeLabel}
                      {period.cityState ? ` · ${period.cityState}` : ''} · {period.summary.totalYears} ano(s)
                      {period.summary.averageScore !== null ? ` · Média ${formatNum(period.summary.averageScore)}` : ''}
                      {period.summary.attendancePct !== null ? ` · Freq. ${formatNum(period.summary.attendancePct, '%')}` : ''}
                    </p>
                  </div>
                </div>
                <span className="mt-1 shrink-0 rounded-xl bg-muted/70 p-1.5 text-muted-foreground">
                  {isSchoolOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                </span>
              </button>

              {isSchoolOpen ? (
                <div className="flex flex-col gap-3 border-t border-dashed border-border bg-background/40 p-3 sm:p-4">
                  {/* Transferências oficiais da escola */}
                  {period.transfers.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {period.transfers.map((tr) => (
                        <span
                          key={tr.id}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-semibold text-muted-foreground"
                        >
                          <ArrowLeftRight className="size-3.5 text-primary" aria-hidden="true" />
                          {tr.direction === 'IN'
                            ? `Recebido de ${tr.schoolName} em ${tr.dateLabel}`
                            : `Transferido para ${tr.schoolName} em ${tr.dateLabel}`}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  {/* Anos letivos da escola */}
                  {period.years.length === 0 ? (
                    <p className="px-2 py-4 text-sm text-muted-foreground">
                      Nenhuma matrícula registrada neste período escolar.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      {period.years.map((yearItem) => (
                        <YearAccordion
                          key={yearItem.id}
                          yearItem={yearItem}
                          isOpen={Boolean(openYears[yearItem.id])}
                          onToggle={() => toggleYear(yearItem.id)}
                          selectedTerm={termByYear[yearItem.id] ?? 'ALL'}
                          onSelectTerm={(term) =>
                            setTermByYear((prev) => ({ ...prev, [yearItem.id]: term }))
                          }
                        />
                      ))}
                    </div>
                  )}
                </div>
              ) : null}
            </section>
          )
        })}
      </div>
    </div>
  )
}

function YearAccordion({
  yearItem,
  isOpen,
  onToggle,
  selectedTerm,
  onSelectTerm,
}: {
  yearItem: PassportYear
  isOpen: boolean
  onToggle: () => void
  selectedTerm: TermFilter
  onSelectTerm: (term: TermFilter) => void
}) {
  const activeAtt = selectedTerm === 'ALL' ? yearItem.attendance : yearItem.attendance.byTerm[selectedTerm]
  const activeAttTotal = activeAtt.present + activeAtt.absent + activeAtt.late + activeAtt.justified
  const activeAttPct =
    selectedTerm === 'ALL'
      ? yearItem.attendance.pct
      : activeAttTotal > 0
        ? Math.round(((activeAtt.present + activeAtt.late + activeAtt.justified) / activeAttTotal) * 1000) / 10
        : null

  const filteredOccurrences =
    selectedTerm === 'ALL'
      ? yearItem.occurrences
      : yearItem.occurrences.filter((o) => o.term === selectedTerm)

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/35"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span
            className={cn(
              'rounded-lg px-2 py-0.5 font-mono text-xs font-extrabold',
              yearItem.isCurrentYear ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground',
            )}
          >
            {yearItem.year}
          </span>
          <span className="font-bold text-sm sm:text-base">
            {yearItem.className ?? yearItem.grade}
          </span>
          {yearItem.className && yearItem.className !== yearItem.grade ? (
            <span className="text-xs text-muted-foreground">({yearItem.grade})</span>
          ) : null}
          {yearItem.achievements.length > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-sun/55 px-2 py-0.5 text-[11px] font-bold text-amber-950">
              <Award className="size-3" aria-hidden="true" />
              {yearItem.achievements.length}
            </span>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {yearItem.finalAverage !== null ? (
            <span className={cn('rounded-lg px-2 py-0.5 font-mono text-xs font-bold', scoreBadgeTone(yearItem.finalAverage))}>
              {formatNum(yearItem.finalAverage)}
            </span>
          ) : null}
          {yearItem.attendancePct !== null ? (
            <span className="hidden rounded-lg bg-muted px-2 py-0.5 font-mono text-xs font-semibold text-muted-foreground sm:inline-block">
              {Math.round(yearItem.attendancePct)}%
            </span>
          ) : null}
          <span className="hidden text-xs font-semibold text-muted-foreground md:inline">
            {yearItem.resultLabel}
          </span>
          {isOpen ? (
            <ChevronDown className="size-4 text-muted-foreground" />
          ) : (
            <ChevronRight className="size-4 text-muted-foreground" />
          )}
        </div>
      </button>

      {isOpen ? (
        <div className="flex flex-col gap-4 border-t border-border p-4">
          {/* Observação pedagógica do ano (quando houver) */}
          {yearItem.notes ? (
            <p className="rounded-xl bg-muted/50 px-3 py-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
              <strong className="font-semibold text-foreground">Síntese do ano:</strong> {yearItem.notes}
            </p>
          ) : null}

          {/* Seletor de Bimestre */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-bold tracking-wide text-muted-foreground uppercase">
              Período:
            </span>
            {(['ALL', 1, 2, 3, 4] as const).map((t) => (
              <button
                key={String(t)}
                type="button"
                onClick={() => onSelectTerm(t)}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-bold transition-colors',
                  selectedTerm === t
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground hover:bg-secondary hover:text-secondary-foreground',
                )}
              >
                {t === 'ALL' ? 'Ano inteiro' : `${t}º Bim`}
              </button>
            ))}
          </div>

          {/* 1. Boletim por Disciplina e Bimestre */}
          {yearItem.subjects.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h4 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-muted-foreground uppercase">
                <BookOpen className="size-3.5 text-primary" aria-hidden="true" />
                Notas por disciplina e professor
              </h4>
              <div className="overflow-x-auto rounded-2xl border border-border">
                <table className="w-full min-w-[460px] text-sm">
                  <thead className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-bold">Disciplina / Professor</th>
                      {selectedTerm === 'ALL' ? (
                        <>
                          <th scope="col" className="px-2 py-2 text-center font-bold">1º B</th>
                          <th scope="col" className="px-2 py-2 text-center font-bold">2º B</th>
                          <th scope="col" className="px-2 py-2 text-center font-bold">3º B</th>
                          <th scope="col" className="px-2 py-2 text-center font-bold">4º B</th>
                          <th scope="col" className="px-3 py-2 text-right font-bold">Média</th>
                        </>
                      ) : (
                        <th scope="col" className="px-3 py-2 text-right font-bold">{selectedTerm}º Bimestre</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {yearItem.subjects.map((sub) => (
                      <tr key={sub.id} className="hover:bg-muted/20">
                        <td className="px-3 py-2.5">
                          <p className="font-semibold leading-tight">{sub.subjectName}</p>
                          {sub.teacherName ? (
                            <p className="text-xs text-muted-foreground">{sub.teacherName}</p>
                          ) : null}
                        </td>
                        {selectedTerm === 'ALL' ? (
                          <>
                            {([1, 2, 3, 4] as const).map((t) => (
                              <td
                                key={t}
                                className={cn(
                                  'px-2 py-2.5 text-center font-mono text-xs font-semibold tabular-nums',
                                  scoreTone(sub.terms[t]),
                                )}
                              >
                                {formatNum(sub.terms[t])}
                              </td>
                            ))}
                            <td className="px-3 py-2.5 text-right">
                              <span
                                className={cn(
                                  'inline-block rounded-lg px-2 py-0.5 font-mono text-xs font-extrabold tabular-nums',
                                  scoreBadgeTone(sub.average),
                                )}
                              >
                                {formatNum(sub.average)}
                              </span>
                            </td>
                          </>
                        ) : (
                          <td className="px-3 py-2.5 text-right">
                            <span
                              className={cn(
                                'inline-block rounded-lg px-2 py-0.5 font-mono text-xs font-extrabold tabular-nums',
                                scoreBadgeTone(sub.terms[selectedTerm]),
                              )}
                            >
                              {formatNum(sub.terms[selectedTerm])}
                            </span>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {/* 2. Frequência */}
          <div className="flex flex-col gap-2">
            <h4 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-muted-foreground uppercase">
              <UserCheck className="size-3.5 text-primary" aria-hidden="true" />
              Frequência {selectedTerm === 'ALL' ? 'no ano' : `no ${selectedTerm}º bimestre`}
            </h4>
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-muted/25 p-3 text-xs">
              <span className="rounded-lg bg-primary/12 px-2.5 py-1 font-mono font-extrabold text-primary">
                {activeAttPct !== null ? `${formatNum(activeAttPct, '%')}` : 'Sem registro'}
              </span>
              <span className="rounded-lg bg-card px-2.5 py-1 font-semibold">
                {activeAtt.present} presença(s)
              </span>
              <span
                className={cn(
                  'rounded-lg px-2.5 py-1 font-semibold',
                  activeAtt.absent > 0 ? 'bg-destructive/12 text-destructive' : 'bg-card text-muted-foreground',
                )}
              >
                {activeAtt.absent} falta(s)
              </span>
              {activeAtt.late > 0 ? (
                <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 font-semibold text-amber-900">
                  {activeAtt.late} atraso(s)
                </span>
              ) : null}
              {activeAtt.justified > 0 ? (
                <span className="rounded-lg bg-card px-2.5 py-1 font-semibold text-muted-foreground">
                  {activeAtt.justified} justificada(s)
                </span>
              ) : null}
            </div>
          </div>

          {/* 3. Conquistas do Ano */}
          {yearItem.achievements.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h4 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-muted-foreground uppercase">
                <Sparkles className="size-3.5 text-accent" aria-hidden="true" />
                Conquistas carimbadas em {yearItem.year}
              </h4>
              <ul className="grid gap-2 sm:grid-cols-2">
                {yearItem.achievements.map((ach) => (
                  <li key={ach.id} className="rounded-2xl border border-border bg-sun/15 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md bg-sun/60 px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-amber-950 uppercase">
                        {ach.categoryLabel}
                      </span>
                      <span className="text-[11px] text-muted-foreground">{ach.dateLabel}</span>
                    </div>
                    <p className="mt-1.5 text-sm font-bold">{ach.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{ach.description}</p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* 4. Ocorrências do Ano */}
          {filteredOccurrences.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h4 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-muted-foreground uppercase">
                <ShieldAlert className="size-3.5 text-primary" aria-hidden="true" />
                Ocorrências e elogios
              </h4>
              <ul className="flex flex-col gap-2">
                {filteredOccurrences.map((occ) => (
                  <li
                    key={occ.id}
                    className={cn(
                      'rounded-2xl border p-3 text-xs',
                      occ.isPositive
                        ? 'border-emerald-300/60 bg-emerald-500/8'
                        : 'border-border bg-muted/25',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">{occ.typeName}</span>
                      <span className="text-muted-foreground">
                        {occ.dateLabel} · {occ.term}º Bim
                      </span>
                    </div>
                    <p className="mt-1 leading-relaxed text-muted-foreground">{occ.description}</p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* 5. Documentos do Ano */}
          {yearItem.documents.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h4 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-muted-foreground uppercase">
                <FileText className="size-3.5 text-primary" aria-hidden="true" />
                Documentos anexados
              </h4>
              <ul className="flex flex-wrap gap-2">
                {yearItem.documents.map((doc) => (
                  <li key={doc.id}>
                    <Link
                      href={doc.href}
                      target="_blank"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-semibold text-primary hover:bg-muted"
                    >
                      <FileText className="size-3.5" aria-hidden="true" />
                      {doc.label} ({doc.kindLabel})
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function KpiBox({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: string
  tone: string
}) {
  return (
    <div className="surface-3d flex items-center gap-3 rounded-xl border border-border bg-card p-3.5">
      <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]', tone)}>
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{label}</p>
        <p className="truncate font-mono text-base font-bold tabular-nums">{value}</p>
      </div>
    </div>
  )
}
