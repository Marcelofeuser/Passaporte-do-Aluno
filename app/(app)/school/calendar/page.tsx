import type { Metadata } from 'next'
import Link from 'next/link'
import { createCalendarEvent, createCalendarType, importBrazilHolidays, setSchoolDay } from '@/app/actions/calendar'
import { createSchoolEvent, deleteSchoolEvent } from '@/app/actions/school-events'
import { EVENT_KIND_LABEL } from '@/lib/school-events'
import { ActionForm } from '@/components/school/action-form'
import { BackLink, Checkbox, Textarea } from '@/components/school/form-fields'
import { Card, CardHeader, EmptyState, PageTitle, RoleStamp } from '@/components/ui/card'
import { Field, Input, Select } from '@/components/ui/field'
import { formatHolidayDate, getBrazilHolidays, getBrazilHolidaysInRange, holidayNoonDate } from '@/lib/brazil-holidays'
import { CALENDAR_AUDIENCES, calendarDate, calendarDateTime, localDate } from '@/lib/calendar'
import { listCalendarEvents, listCalendarTypes, listSchoolDays } from '@/lib/calendar-queries'
import { listAgendaEntries } from '@/lib/agenda-queries'
import { listAcademicYears, listClasses, listSubjects } from '@/lib/school-queries'
import { requireSchoolPage } from '@/lib/school-page'

export const metadata: Metadata = { title: 'Calendário' }

function normalizeTitle(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
}

export default async function SchoolCalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>
}) {
  const { schoolId, role } = await requireSchoolPage('school:view_calendar')
  const sp = await searchParams
  const currentYear = Number(localDate(new Date()).slice(0, 4))
  const parsedYear = Number(sp.year)
  const selectedYear = Number.isInteger(parsedYear) && parsedYear >= 2000 && parsedYear <= 2100 ? parsedYear : currentYear

  const now = new Date()
  const horizon = new Date(Date.now() + 120 * 86_400_000)
  const canManage = role === 'SCHOOL_ADMIN' || role === 'COORDINATOR'

  const [types, dbEvents, schoolDays, academicYears] = await Promise.all([
    listCalendarTypes(schoolId),
    listCalendarEvents(schoolId, role, now, horizon),
    listSchoolDays(schoolId, `${selectedYear}-01-01`, `${selectedYear}-12-31`),
    listAcademicYears(schoolId),
  ])

  const [classes, subjects, schoolEvents] = canManage
    ? await Promise.all([listClasses(schoolId), listSubjects(schoolId), listAgendaEntries(schoolId, role, now, horizon, [])])
    : [[], [], []]

  const yearChoices = [...new Set([currentYear - 1, currentYear, currentYear + 1, selectedYear, ...academicYears.map((y) => y.year)])]
    .filter((y) => y >= 2000 && y <= 2100)
    .sort((a, b) => a - b)

  const officialDates = getBrazilHolidays(selectedYear, { includeOptional: true })
  const schoolDayByDate = new Map(schoolDays.map((d) => [d.day, d]))

  const existingKeys = new Set(dbEvents.map((e) => `${localDate(e.startsAt)}::${normalizeTitle(e.title)}`))
  const upcomingHolidays = getBrazilHolidaysInRange(now, horizon)
    .filter((h) => !existingKeys.has(`${h.date}::${normalizeTitle(h.name)}`))
    .map((h) => ({
      id: `br-holiday-${h.date}`,
      title: h.name,
      description: `${h.legalBasis} · Dia não letivo`,
      startsAt: holidayNoonDate(h.date),
      location: 'Brasil',
      isSchoolDay: false,
      typeName: h.kindLabel,
      allDay: true,
    }))

  const upcomingEvents = [
    ...dbEvents.map((e) => ({ ...e, allDay: !e.isSchoolDay })),
    ...upcomingHolidays,
  ].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())

  return <>
    <BackLink href="/school">Escola</BackLink>
    <PageTitle title="Calendário escolar" description="Feriados nacionais oficiais do Brasil, eventos, dias letivos e comunicados visíveis conforme o público definido." />

    <Card>
      <CardHeader
        title={`Feriados oficiais do Brasil — ${selectedYear}`}
        description="Calendário nacional oficial (fixos e móveis calculados pela Páscoa) conforme legislação federal e portaria do MGI/DOU."
        action={
          <nav aria-label="Escolher ano dos feriados" className="flex flex-wrap gap-1.5">
            {yearChoices.map((y) => (
              <Link
                key={y}
                href={`/school/calendar?year=${y}`}
                aria-current={y === selectedYear ? 'page' : undefined}
                className="rounded-md border border-border px-2.5 py-1 font-mono text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground"
              >
                {y}
              </Link>
            ))}
          </nav>
        }
      />

      {canManage ? (
        <div className="border-b border-border bg-muted/30 px-5 py-4">
          <ActionForm
            action={importBrazilHolidays}
            submitLabel={`Aplicar feriados de ${selectedYear} ao calendário letivo`}
            pendingLabel="Aplicando feriados…"
            resetOnSuccess={false}
            className="gap-3"
          >
            <input type="hidden" name="year" value={selectedYear} />
            <p className="text-sm text-muted-foreground">
              Os feriados nacionais já aparecem automaticamente na agenda das famílias e na chamada. Clique abaixo para também gravá-los como{' '}
              <strong className="font-semibold text-foreground">dias não letivos</strong> e eventos oficiais da escola em {selectedYear}.
            </p>
            <Checkbox
              id="includeOptional"
              name="includeOptional"
              label="Incluir pontos facultativos nacionais (Carnaval, Quarta-feira de Cinzas e Corpus Christi)"
            />
          </ActionForm>
        </div>
      ) : null}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th scope="col" className="px-5 py-2.5 font-semibold">Data</th>
              <th scope="col" className="px-5 py-2.5 font-semibold">Feriado / Data</th>
              <th scope="col" className="px-5 py-2.5 font-semibold">Classificação</th>
              <th scope="col" className="px-5 py-2.5 font-semibold">Base legal</th>
              <th scope="col" className="px-5 py-2.5 font-semibold">Status na escola</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {officialDates.map((h) => {
              const formatted = formatHolidayDate(h.date)
              const registered = schoolDayByDate.get(h.date)
              return (
                <tr key={h.date} className="hover:bg-muted/30">
                  <td className="whitespace-nowrap px-5 py-3">
                    <span className="font-mono font-semibold tabular-nums">{formatted.date}</span>
                    <span className="block text-xs capitalize text-muted-foreground">{formatted.weekday}</span>
                  </td>
                  <td className="px-5 py-3 font-medium">
                    {h.name}
                    {h.movable ? <span className="ml-2 text-xs text-muted-foreground">(data móvel)</span> : null}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3">
                    {h.kind === 'HOLIDAY' ? (
                      <RoleStamp>Feriado nacional</RoleStamp>
                    ) : (
                      <span className="inline-flex items-center rounded-md border border-border bg-muted px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Ponto facultativo
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-xs text-muted-foreground">{h.legalBasis}</td>
                  <td className="whitespace-nowrap px-5 py-3 text-xs">
                    {registered ? (
                      registered.isSchoolDay ? (
                        <span className="font-semibold text-primary">Letivo (exceção)</span>
                      ) : (
                        <span className="font-semibold text-destructive">Não letivo registrado</span>
                      )
                    ) : h.kind === 'HOLIDAY' ? (
                      <span className="text-muted-foreground">Ativo na agenda</span>
                    ) : (
                      <span className="text-muted-foreground">Opcional</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Card>

    {canManage ? <div className="grid gap-4 lg:grid-cols-2">
      <Card><CardHeader title="Novo tipo de evento" /><ActionForm action={createCalendarType} submitLabel="Criar tipo" className="p-4">
        <Field label="Nome" htmlFor="name"><Input id="name" name="name" required maxLength={80} /></Field>
        <Field label="Visibilidade" htmlFor="audience"><Select id="audience" name="audience" defaultValue="ALL">{Object.entries(CALENDAR_AUDIENCES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</Select></Field>
      </ActionForm></Card>
      <Card><CardHeader title="Novo evento" /><ActionForm action={createCalendarEvent} submitLabel="Adicionar evento" className="p-4">
        <Field label="Tipo" htmlFor="typeId"><Select id="typeId" name="typeId" required defaultValue=""><option value="" disabled>Selecione…</option>{types.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</Select></Field>
        <Field label="Título" htmlFor="title"><Input id="title" name="title" required maxLength={160} /></Field>
        <Field label="Início" htmlFor="startsAt"><Input id="startsAt" name="startsAt" type="datetime-local" required /></Field>
        <Field label="Local" htmlFor="location"><Input id="location" name="location" maxLength={120} /></Field>
        <Field label="Descrição" htmlFor="description"><Textarea id="description" name="description" maxLength={500} /></Field>
      </ActionForm></Card>
    </div> : null}

    {canManage ? <Card>
      <CardHeader title="Dia letivo" description="Registre feriados municipais/estaduais, recessos e sábados letivos ou reposições para o calendário escolar." />
      <ActionForm action={setSchoolDay} submitLabel="Salvar dia" className="p-4 sm:flex-row sm:items-end">
        <Field label="Data" htmlFor="day"><Input id="day" name="day" type="date" required /></Field>
        <Field label="Situação" htmlFor="isSchoolDay"><Select id="isSchoolDay" name="isSchoolDay" defaultValue="false"><option value="true">Letivo</option><option value="false">Não letivo</option></Select></Field>
        <Field label="Motivo" htmlFor="reason"><Input id="reason" name="reason" maxLength={200} placeholder="Ex.: Feriado municipal ou sábado letivo" /></Field>
      </ActionForm>
      {schoolDays.length > 0 ? (
        <div className="border-t border-border">
          <p className="bg-muted/40 px-5 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Dias registrados em {selectedYear} ({schoolDays.length})
          </p>
          <ul className="divide-y divide-border">
            {schoolDays.map((d) => {
              const formatted = formatHolidayDate(d.day)
              return (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-sm">
                  <span>
                    <span className="font-mono font-semibold tabular-nums">{formatted.date}</span>
                    <span className="ml-2 text-xs capitalize text-muted-foreground">({formatted.weekday})</span>
                    {d.reason ? <span className="ml-2 text-foreground">— {d.reason}</span> : null}
                  </span>
                  <span className={d.isSchoolDay ? 'text-xs font-semibold text-primary' : 'text-xs font-semibold text-destructive'}>
                    {d.isSchoolDay ? 'Letivo' : 'Não letivo'}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}
    </Card> : null}

    <Card>
      <CardHeader title="Próximos eventos e feriados" description="Eventos escolares e feriados nacionais oficiais nos próximos 120 dias." />
      {upcomingEvents.length ? (
        <ul className="divide-y divide-border">
          {upcomingEvents.map((event) => (
            <li key={event.id} className="p-4">
              <div className="flex flex-wrap items-center gap-2">
                <strong>{event.title}</strong>
                {!event.isSchoolDay ? <RoleStamp>{event.typeName}</RoleStamp> : null}
              </div>
              <p className="text-sm text-muted-foreground">
                {event.typeName} · {event.allDay ? `${calendarDate(event.startsAt)} (Dia todo)` : calendarDateTime(event.startsAt)}
                {event.location ? ` · ${event.location}` : ''}
              </p>
              {event.description ? <p className="mt-1 text-sm">{event.description}</p> : null}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Nenhum evento próximo" description="Os próximos eventos e feriados aparecerão aqui." />
      )}
    </Card>

    {canManage ? <Card><CardHeader title="Agenda: provas, trabalhos e eventos" description="Publicados na agenda das famílias da turma (ou de toda a escola, sem turma)." /><ActionForm action={createSchoolEvent} submitLabel="Publicar na agenda" className="p-4 grid gap-4 sm:grid-cols-2">
      <Field label="Tipo" htmlFor="kind"><Select id="kind" name="kind" defaultValue="EVENT">{Object.entries(EVENT_KIND_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></Field>
      <Field label="Título" htmlFor="eventTitle"><Input id="eventTitle" name="title" required maxLength={160} /></Field>
      <Field label="Turma (opcional)" htmlFor="eventClass"><Select id="eventClass" name="classId" defaultValue=""><option value="">Toda a escola</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.grade} ({c.year})</option>)}</Select></Field>
      <Field label="Disciplina (opcional)" htmlFor="eventSubject"><Select id="eventSubject" name="subjectId" defaultValue=""><option value="">—</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
      <Field label="Data" htmlFor="eventDate"><Input id="eventDate" name="date" type="date" required /></Field>
      <Field label="Hora" htmlFor="eventTime"><Input id="eventTime" name="time" type="time" defaultValue="08:00" required /></Field>
      <Field label="Local" htmlFor="eventLocation"><Input id="eventLocation" name="location" maxLength={160} /></Field>
      <Field label="Descrição" htmlFor="eventDescription"><Textarea id="eventDescription" name="description" maxLength={2000} /></Field>
    </ActionForm>
    {schoolEvents.filter((e) => e.source === 'SCHOOL_EVENT').length ? <ul className="divide-y divide-border border-t border-border">{schoolEvents.filter((e) => e.source === 'SCHOOL_EVENT').map((entry) => <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 p-4"><span><strong>{entry.title}</strong><span className="block text-sm text-muted-foreground">{entry.kindLabel}{entry.className ? ` · ${entry.className}` : ''}{entry.subjectName ? ` · ${entry.subjectName}` : ''} · {calendarDateTime(entry.startsAt)}</span></span><ActionForm action={deleteSchoolEvent} submitLabel="Remover" className="p-0"><input type="hidden" name="eventId" value={entry.id.replace('evt-', '')} /></ActionForm></li>)}</ul> : <EmptyState title="Agenda vazia" description="Provas, trabalhos e eventos publicados aparecem aqui." />}
    </Card> : null}
  </>
}