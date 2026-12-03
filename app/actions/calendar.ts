'use server'

import { and, eq, gte, isNull, lte, sql } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { recordAudit } from '@/lib/audit'
import { getBrazilHolidays, holidayNoonDate } from '@/lib/brazil-holidays'
import { db } from '@/lib/db'
import { appointment, appointmentSlot, calendarEvent, calendarEventType, parent, schoolDay, student, studentParent, studentPassport } from '@/lib/db/schema'
import { isCalendarAudience, isoDate, localDate } from '@/lib/calendar'
import { requireSchoolAction, runAction, UUID_RE } from '@/lib/school-action'
import type { ActionState } from '@/lib/validation'

function value(formData: FormData, key: string, max = 500) {
  return String(formData.get(key) ?? '').trim().slice(0, max)
}

function refresh() {
  revalidatePath('/school/calendar')
  revalidatePath('/school/appointments')
  revalidatePath('/school/attendance')
  revalidatePath('/family')
  revalidatePath('/family/agenda')
  revalidatePath('/family/appointments')
}

export async function createCalendarType(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAction('calendar.type_create_failed', async () => {
    const { schoolId } = await requireSchoolAction('school:manage_calendar')
    const name = value(formData, 'name', 80)
    const audience = value(formData, 'audience')
    if (!name || !isCalendarAudience(audience)) return { ok: false, message: 'Informe o nome e a visibilidade do tipo.' }
    await db.insert(calendarEventType).values({ schoolId, name, audience })
    refresh()
    return { ok: true, message: 'Tipo de evento criado.' }
  })
}

export async function createCalendarEvent(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAction('calendar.event_create_failed', async () => {
    const { schoolId, userId } = await requireSchoolAction('school:manage_calendar')
    const typeId = value(formData, 'typeId')
    const title = value(formData, 'title', 160)
    const startsAt = value(formData, 'startsAt', 40)
    if (!UUID_RE.test(typeId) || !title || Number.isNaN(Date.parse(startsAt))) return { ok: false, message: 'Preencha o tipo, título e data do evento.' }
    await db.insert(calendarEvent).values({ schoolId, typeId, title, startsAt: new Date(startsAt), description: value(formData, 'description') || null, location: value(formData, 'location', 120) || null, createdBy: userId })
    refresh()
    return { ok: true, message: 'Evento criado.' }
  })
}

export async function setSchoolDay(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAction('calendar.day_update_failed', async () => {
    const { schoolId, userId } = await requireSchoolAction('school:manage_calendar')
    const day = value(formData, 'day', 10)
    const isSchoolDay = value(formData, 'isSchoolDay') === 'true'
    if (!isoDate(day)) return { ok: false, message: 'Data inválida.' }
    await db.insert(schoolDay).values({ schoolId, day, isSchoolDay, reason: value(formData, 'reason', 200) || null, createdBy: userId }).onConflictDoUpdate({ target: [schoolDay.schoolId, schoolDay.day], set: { isSchoolDay, reason: value(formData, 'reason', 200) || null, updatedAt: new Date() } })
    refresh()
    return { ok: true, message: 'Dia letivo atualizado.' }
  })
}

function normalizeText(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
}

export async function importBrazilHolidays(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAction('calendar.brazil_holidays_import_failed', async () => {
    const { schoolId, userId } = await requireSchoolAction('school:manage_calendar')
    const year = Number(value(formData, 'year', 4))
    const includeOptional = formData.get('includeOptional') === 'on' || formData.get('includeOptional') === 'true'
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      return { ok: false, message: 'Informe um ano válido entre 2000 e 2100.' }
    }

    const holidays = getBrazilHolidays(year, { includeOptional })
    const yearStart = new Date(`${year}-01-01T00:00:00-03:00`)
    const yearEnd = new Date(`${year}-12-31T23:59:59-03:00`)

    const insertedEvents = await db.transaction(async (tx) => {
      const existingTypes = await tx
        .select({ id: calendarEventType.id, name: calendarEventType.name })
        .from(calendarEventType)
        .where(and(eq(calendarEventType.schoolId, schoolId), isNull(calendarEventType.deletedAt)))

      const ensureType = async (name: string, color: string) => {
        const found = existingTypes.find((t) => normalizeText(t.name) === normalizeText(name))
        if (found) return found.id
        const [created] = await tx
          .insert(calendarEventType)
          .values({ schoolId, name, color, audience: 'ALL' })
          .returning({ id: calendarEventType.id })
        existingTypes.push({ id: created.id, name })
        return created.id
      }

      const holidayTypeId = await ensureType('Feriado nacional', 'AMBER')
      const optionalTypeId = includeOptional ? await ensureType('Ponto facultativo', 'SLATE') : holidayTypeId

      const existingEvents = await tx
        .select({ title: calendarEvent.title, startsAt: calendarEvent.startsAt })
        .from(calendarEvent)
        .where(
          and(
            eq(calendarEvent.schoolId, schoolId),
            isNull(calendarEvent.deletedAt),
            gte(calendarEvent.startsAt, yearStart),
            lte(calendarEvent.startsAt, yearEnd),
          ),
        )
      const existingKeys = new Set(existingEvents.map((e) => `${localDate(e.startsAt)}::${normalizeText(e.title)}`))

      let createdCount = 0
      for (const h of holidays) {
        const reason = `${h.name} (${h.kindLabel})`
        await tx
          .insert(schoolDay)
          .values({ schoolId, day: h.date, isSchoolDay: false, reason, createdBy: userId })
          .onConflictDoUpdate({
            target: [schoolDay.schoolId, schoolDay.day],
            set: { isSchoolDay: false, reason, updatedAt: new Date() },
          })

        const key = `${h.date}::${normalizeText(h.name)}`
        if (!existingKeys.has(key)) {
          await tx.insert(calendarEvent).values({
            schoolId,
            typeId: h.kind === 'OPTIONAL' ? optionalTypeId : holidayTypeId,
            title: h.name,
            description: `${h.legalBasis} · Dia não letivo`,
            startsAt: holidayNoonDate(h.date),
            endsAt: new Date(`${h.date}T23:59:59-03:00`),
            location: 'Brasil',
            isSchoolDay: false,
            createdBy: userId,
          })
          existingKeys.add(key)
          createdCount++
        }
      }
      return createdCount
    })

    await recordAudit({
      action: 'calendar.brazil_holidays_imported',
      entityType: 'calendar',
      entityId: String(year),
      schoolId,
      actorUserId: userId,
      metadata: { year, includeOptional, totalDates: holidays.length, insertedEvents },
    })

    refresh()
    return {
      ok: true,
      message: `${holidays.length} data(s) oficial(is) de ${year} aplicada(s) aos dias não letivos${insertedEvents > 0 ? ` e ${insertedEvents} evento(s) adicionado(s) ao calendário` : ' (eventos já estavam cadastrados)'}.`,
    }
  })
}

export async function createAppointmentSlot(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAction('appointment.slot_create_failed', async () => {
    const { schoolId, userId } = await requireSchoolAction('school:manage_appointments')
    const startsAt = value(formData, 'startsAt', 40)
    const endsAt = value(formData, 'endsAt', 40)
    const capacity = Number(value(formData, 'capacity') || 1)
    if (Number.isNaN(Date.parse(startsAt)) || Number.isNaN(Date.parse(endsAt)) || capacity < 1) return { ok: false, message: 'Informe datas válidas e capacidade positiva.' }
    const teacherId = value(formData, 'teacherId')
    await db.insert(appointmentSlot).values({ schoolId, teacherId: UUID_RE.test(teacherId) ? teacherId : null, startsAt: new Date(startsAt), endsAt: new Date(endsAt), capacity, location: value(formData, 'location', 120) || null, createdBy: userId })
    refresh()
    return { ok: true, message: 'Horário disponibilizado.' }
  })
}

export async function bookAppointment(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAction('appointment.book_failed', async () => {
    const { schoolId, userId, ctx } = await requireSchoolAction('family:book_appointments')
    const slotId = value(formData, 'slotId')
    const studentId = value(formData, 'studentId')
    if (!UUID_RE.test(slotId) || !UUID_RE.test(studentId)) return { ok: false, message: 'Horário ou aluno inválido.' }
    let belongsToFamily = false
    if (ctx.active?.role === 'STUDENT') {
      const [ownedStudent] = await db
        .select({ id: student.id })
        .from(student)
        .innerJoin(studentPassport, eq(studentPassport.id, student.passportId))
        .where(and(eq(student.id, studentId), eq(student.schoolId, schoolId), eq(student.userId, userId), eq(studentPassport.currentSchoolId, schoolId), eq(studentPassport.currentStudentId, studentId), isNull(student.deletedAt)))
        .limit(1)
      belongsToFamily = Boolean(ownedStudent)
    } else if (ctx.active?.role === 'PARENT') {
      const [linkedStudent] = await db
        .select({ id: student.id })
        .from(student)
        .innerJoin(studentPassport, eq(studentPassport.id, student.passportId))
        .innerJoin(studentParent, eq(studentParent.studentId, student.id))
        .innerJoin(parent, eq(parent.id, studentParent.parentId))
        .where(and(eq(student.id, studentId), eq(student.schoolId, schoolId), eq(studentPassport.currentSchoolId, schoolId), eq(studentPassport.currentStudentId, studentId), eq(parent.schoolId, schoolId), eq(parent.userId, userId), isNull(student.deletedAt), isNull(parent.deletedAt)))
        .limit(1)
      belongsToFamily = Boolean(linkedStudent)
    }
    if (!belongsToFamily) return { ok: false, message: 'Este aluno não está vinculado à sua conta nesta escola.' }

    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`${schoolId}:${slotId}`}, 0))`)
      const [slot] = await tx.select({ capacity: appointmentSlot.capacity, startsAt: appointmentSlot.startsAt }).from(appointmentSlot).where(and(eq(appointmentSlot.id, slotId), eq(appointmentSlot.schoolId, schoolId), isNull(appointmentSlot.deletedAt)))
      if (!slot) return 'missing'
      if (slot.startsAt <= new Date()) return 'expired'
      const [existing] = await tx.select({ id: appointment.id, status: appointment.status }).from(appointment).where(and(eq(appointment.schoolId, schoolId), eq(appointment.slotId, slotId), eq(appointment.studentId, studentId))).limit(1)
      if (existing?.status === 'BOOKED') return 'duplicate'
      const [booked] = await tx.select({ n: sql<number>`count(*)::int` }).from(appointment).where(and(eq(appointment.slotId, slotId), eq(appointment.status, 'BOOKED')))
      if ((booked?.n ?? 0) >= slot.capacity) return 'full'
      if (existing) {
        if (existing.status !== 'CANCELLED') return 'duplicate'
        await tx.update(appointment).set({ status: 'BOOKED', bookedBy: ctx.user.id, updatedAt: new Date() }).where(eq(appointment.id, existing.id))
      } else {
        await tx.insert(appointment).values({ schoolId, slotId, studentId, bookedBy: ctx.user.id })
      }
      return 'ok'
    })
    if (result !== 'ok') return { ok: false, message: result === 'full' ? 'Este horário já está lotado.' : result === 'expired' ? 'Este horário já passou.' : result === 'duplicate' ? 'Este aluno já possui um agendamento neste horário.' : 'Horário não encontrado.' }
    refresh()
    return { ok: true, message: 'Atendimento agendado.' }
  })
}

export async function cancelAppointment(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAction('appointment.cancel_failed', async () => {
    const { schoolId, userId } = await requireSchoolAction('family:book_appointments')
    const id = value(formData, 'appointmentId')
    if (!UUID_RE.test(id)) return { ok: false, message: 'Agendamento inválido.' }
    await db.update(appointment).set({ status: 'CANCELLED', updatedAt: new Date() }).where(and(eq(appointment.id, id), eq(appointment.schoolId, schoolId), eq(appointment.bookedBy, userId), eq(appointment.status, 'BOOKED')))
    refresh()
    return { ok: true, message: 'Atendimento cancelado.' }
  })
}