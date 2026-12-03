import { and, asc, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm'
import { getBrazilHolidaysInRange, holidayNoonDate } from '@/lib/brazil-holidays'
import { localDate } from '@/lib/calendar'
import { db } from '@/lib/db'
import { calendarEvent, calendarEventType, schoolClass, schoolDay, schoolEvent, subject } from '@/lib/db/schema'
import type { Role } from '@/lib/rbac'

export type SchoolEventKind = 'EVENT' | 'EXAM' | 'ASSIGNMENT'

export type AgendaEntry = {
  id: string
  source: 'SCHOOL_EVENT' | 'CALENDAR_EVENT' | 'NATIONAL_HOLIDAY'
  kind: string
  kindLabel: string
  title: string
  description: string | null
  startsAt: Date
  allDay: boolean
  location: string | null
  scope: 'school' | 'class'
  className: string | null
  subjectName: string | null
}

const KIND_LABEL: Record<string, string> = {
  EVENT: 'Evento',
  EXAM: 'Prova',
  ASSIGNMENT: 'Trabalho',
  HOLIDAY: 'Feriado nacional',
}

function normalizeTitle(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
}

/**
 * Agenda consolidada no intervalo [from, to]: eventos gerais da escola, feriados
 * nacionais oficiais do Brasil e provas/trabalhos das turmas informadas. Tenant-safe.
 */
export async function listAgendaEntries(
  schoolId: string,
  role: Role,
  from: Date,
  to: Date,
  classIds: string[],
): Promise<AgendaEntry[]> {
  const audiences = role === 'PARENT' || role === 'STUDENT' ? ['ALL', 'FAMILY'] : ['ALL', 'FAMILY', 'STAFF']
  const fromIso = localDate(from)
  const toIso = localDate(to)

  const [calendarRows, eventRows, schoolDayRows] = await Promise.all([
    db
      .select({
        id: calendarEvent.id,
        title: calendarEvent.title,
        description: calendarEvent.description,
        startsAt: calendarEvent.startsAt,
        location: calendarEvent.location,
        isSchoolDay: calendarEvent.isSchoolDay,
        typeName: calendarEventType.name,
      })
      .from(calendarEvent)
      .innerJoin(calendarEventType, and(eq(calendarEventType.id, calendarEvent.typeId), eq(calendarEventType.schoolId, schoolId)))
      .where(
        and(
          eq(calendarEvent.schoolId, schoolId),
          isNull(calendarEvent.deletedAt),
          gte(calendarEvent.startsAt, from),
          lte(calendarEvent.startsAt, to),
          inArray(calendarEventType.audience, audiences),
        ),
      ),
    db
      .select({
        id: schoolEvent.id,
        kind: schoolEvent.kind,
        title: schoolEvent.title,
        description: schoolEvent.description,
        startsAt: schoolEvent.startsAt,
        location: schoolEvent.location,
        classId: schoolEvent.classId,
        className: schoolClass.name,
        subjectName: subject.name,
      })
      .from(schoolEvent)
      .leftJoin(schoolClass, and(eq(schoolClass.id, schoolEvent.classId), eq(schoolClass.schoolId, schoolId)))
      .leftJoin(subject, and(eq(subject.id, schoolEvent.subjectId), eq(subject.schoolId, schoolId)))
      .where(
        and(
          eq(schoolEvent.schoolId, schoolId),
          isNull(schoolEvent.deletedAt),
          gte(schoolEvent.startsAt, from),
          lte(schoolEvent.startsAt, to),
          classIds.length ? or(isNull(schoolEvent.classId), inArray(schoolEvent.classId, classIds)) : isNull(schoolEvent.classId),
        ),
      )
      .orderBy(asc(schoolEvent.startsAt)),
    db
      .select({ day: schoolDay.day, isSchoolDay: schoolDay.isSchoolDay, reason: schoolDay.reason })
      .from(schoolDay)
      .where(and(eq(schoolDay.schoolId, schoolId), gte(schoolDay.day, fromIso), lte(schoolDay.day, toIso))),
  ])

  const dayOverride = new Map(schoolDayRows.map((row) => [row.day, row]))
  const existingCalendarKeys = new Set(
    calendarRows.map((r) => `${localDate(r.startsAt)}::${normalizeTitle(r.title)}`),
  )

  const nationalHolidays = getBrazilHolidaysInRange(fromIso, toIso)
    .filter((h) => !existingCalendarKeys.has(`${h.date}::${normalizeTitle(h.name)}`))
    .map((h): AgendaEntry => {
      const override = dayOverride.get(h.date)
      const statusNote = override?.isSchoolDay
        ? `Dia letivo mantido pela escola${override.reason ? ` (${override.reason})` : ''}`
        : 'Dia não letivo'
      return {
        id: `br-holiday-${h.date}`,
        source: 'NATIONAL_HOLIDAY',
        kind: 'HOLIDAY',
        kindLabel: h.kindLabel,
        title: h.name,
        description: `${h.legalBasis} · ${statusNote}`,
        startsAt: holidayNoonDate(h.date),
        allDay: true,
        location: 'Brasil',
        scope: 'school',
        className: null,
        subjectName: null,
      }
    })

  const entries: AgendaEntry[] = [
    ...nationalHolidays,
    ...calendarRows.map((r) => {
      const isHoliday = !r.isSchoolDay
      return {
        id: `cal-${r.id}`,
        source: 'CALENDAR_EVENT' as const,
        kind: isHoliday ? 'HOLIDAY' : 'EVENT',
        kindLabel: r.typeName,
        title: r.title,
        description: r.description,
        startsAt: r.startsAt,
        allDay: isHoliday,
        location: r.location,
        scope: 'school' as const,
        className: null,
        subjectName: null,
      }
    }),
    ...eventRows.map((r) => ({
      id: `evt-${r.id}`,
      source: 'SCHOOL_EVENT' as const,
      kind: r.kind,
      kindLabel: KIND_LABEL[r.kind] ?? r.kind,
      title: r.title,
      description: r.description,
      startsAt: r.startsAt,
      allDay: false,
      location: r.location,
      scope: r.classId ? ('class' as const) : ('school' as const),
      className: r.className,
      subjectName: r.subjectName,
    })),
  ]

  return entries.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
}
