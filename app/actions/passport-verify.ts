'use server'

import { revalidatePath } from 'next/cache'
import { and, desc, eq, gte, isNull } from 'drizzle-orm'
import { localDate } from '@/lib/calendar'
import { db } from '@/lib/db'
import {
  accessDevice,
  enrollment,
  notification,
  parent,
  passportVerification,
  schoolClass,
  student,
  studentAccessLog,
  studentParent,
} from '@/lib/db/schema'
import { recordAudit } from '@/lib/audit'
import { logger } from '@/lib/logger'
import { runAction, requireSchoolAction, UUID_RE } from '@/lib/school-action'
import type { ActionState } from '@/lib/validation'

export type VerifyResult = {
  ok: boolean
  status: 'VALID' | 'REVOKED' | 'NOT_FOUND'
  studentName?: string
  socialName?: string | null
  registrationCode?: string | null
  message: string
}

export type CameraAccessMode = 'AUTO' | 'ENTRADA' | 'SAIDA'

export type CameraAccessResult = {
  ok: boolean
  status: 'RECORDED' | 'DUPLICATE' | 'REVOKED' | 'NOT_FOUND' | 'ERROR'
  type?: 'ENTRADA' | 'SAIDA'
  studentId?: string
  studentName?: string
  registrationCode?: string | null
  className?: string | null
  occurredAt?: string
  notifiedGuardians?: number
  message: string
}

function cleanPassportToken(raw: string) {
  return raw.trim().replace(/^.*[?&]token=/, '')
}

function brazilStartOfDay(now = new Date()) {
  return new Date(`${localDate(now)}T00:00:00-03:00`)
}

/** Validação em duas etapas (consulta → registro): consulta o token sem gravar leitura. */
export async function lookupPassport(token: string): Promise<VerifyResult> {
  const clean = cleanPassportToken(token)
  if (clean.length < 16) {
    return { ok: false, status: 'NOT_FOUND', message: 'Código muito curto ou inválido.' }
  }
  const [row] = await db
    .select({
      studentId: student.id,
      fullName: student.fullName,
      socialName: student.socialName,
      registrationCode: student.registrationCode,
      passportActive: student.passportActive,
      schoolId: student.schoolId,
    })
    .from(student)
    .where(eq(student.passportToken, clean))
    .limit(1)
  if (!row) return { ok: false, status: 'NOT_FOUND', message: 'Passaporte não encontrado.' }
  if (!row.passportActive) return { ok: false, status: 'REVOKED', message: 'Passaporte revogado pela escola.' }
  return {
    ok: true,
    status: 'VALID',
    studentName: row.fullName,
    socialName: row.socialName,
    registrationCode: row.registrationCode,
    message: 'Passaporte válido.',
  }
}

/** Confirma a leitura: grava a verificação (auditoria) para o token válido/revogado. */
export async function confirmPassportVerification(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction('passport.verify', async () => {
    const { schoolId, userId } = await requireSchoolAction('school:view_access')
    const token = String(formData.get('token') ?? '')
    const result = await lookupPassport(token)
    if (result.status === 'NOT_FOUND') {
      return { ok: false, message: result.message }
    }

    const clean = cleanPassportToken(token)
    const [row] = await db
      .select({ studentId: student.id, schoolId: student.schoolId })
      .from(student)
      .where(eq(student.passportToken, clean))
      .limit(1)

    // Tenant check: só registra verificação de aluno da escola do validador.
    if (!row || row.schoolId !== schoolId) {
      return { ok: false, message: 'Passaporte pertence a outra escola.' }
    }

    await db.insert(passportVerification).values({
      schoolId,
      studentId: row.studentId,
      verifierUserId: userId,
      status: result.status,
    })
    await recordAudit({
      action: 'passport.verified',
      entityType: 'passport_verification',
      entityId: row.studentId,
      schoolId,
      actorUserId: userId,
      metadata: { status: result.status },
    })
    revalidatePath('/school/passport/verify')
    return { ok: result.ok, message: result.message }
  })
}

/**
 * Registra entrada ou saída do aluno a partir da câmera da aba Carteirinhas (QR Code).
 * - Multi-tenant: valida que a carteirinha pertence à escola ativa.
 * - Modo AUTO: alterna Entrada/Saída com base na última passagem de hoje.
 * - Anti-duplicidade: ignora releitura em até 3 minutos sem inverter o tipo.
 * - Notifica responsáveis vinculados e grava auditoria + verificação do passaporte.
 */
export async function recordPassportCameraAccess(input: {
  token: string
  mode: CameraAccessMode
  deviceId?: string
  cameraLabel?: string
}): Promise<CameraAccessResult> {
  try {
    const { schoolId, userId } = await requireSchoolAction('school:manage_access')
    const clean = cleanPassportToken(input.token)
    if (clean.length < 16) {
      return { ok: false, status: 'NOT_FOUND', message: 'QR Code inválido ou incompleto.' }
    }

    const mode: CameraAccessMode =
      input.mode === 'ENTRADA' || input.mode === 'SAIDA' ? input.mode : 'AUTO'

    const [row] = await db
      .select({
        studentId: student.id,
        fullName: student.fullName,
        socialName: student.socialName,
        registrationCode: student.registrationCode,
        passportActive: student.passportActive,
        className: schoolClass.name,
      })
      .from(student)
      .leftJoin(enrollment, and(eq(enrollment.studentId, student.id), eq(enrollment.status, 'ACTIVE')))
      .leftJoin(schoolClass, eq(schoolClass.id, enrollment.classId))
      .where(and(eq(student.passportToken, clean), eq(student.schoolId, schoolId), isNull(student.deletedAt)))
      .limit(1)

    if (!row) {
      return { ok: false, status: 'NOT_FOUND', message: 'Carteirinha não encontrada nesta escola.' }
    }

    const studentName = row.socialName || row.fullName
    if (!row.passportActive) {
      await db.insert(passportVerification).values({
        schoolId,
        studentId: row.studentId,
        verifierUserId: userId,
        status: 'REVOKED',
      })
      return {
        ok: false,
        status: 'REVOKED',
        studentId: row.studentId,
        studentName,
        registrationCode: row.registrationCode,
        className: row.className,
        message: `Carteirinha de ${studentName} está revogada. Emita uma nova via antes de liberar o acesso.`,
      }
    }

    // Dispositivo opcional vinculado à câmera da estação.
    let validDeviceId: string | null = null
    let deviceName: string | null = null
    if (input.deviceId && UUID_RE.test(input.deviceId)) {
      const [dev] = await db
        .select({ id: accessDevice.id, name: accessDevice.name })
        .from(accessDevice)
        .where(
          and(
            eq(accessDevice.id, input.deviceId),
            eq(accessDevice.schoolId, schoolId),
            eq(accessDevice.isActive, true),
            isNull(accessDevice.deletedAt),
          ),
        )
        .limit(1)
      if (dev) {
        validDeviceId = dev.id
        deviceName = dev.name
        await db.update(accessDevice).set({ lastSeenAt: new Date() }).where(eq(accessDevice.id, dev.id))
      }
    }

    // Resolve tipo de passagem e verifica anti-duplicidade (3 minutos).
    let type: 'ENTRADA' | 'SAIDA'
    const now = new Date()
    const since = new Date(now.getTime() - 3 * 60_000)

    if (mode === 'AUTO') {
      const [lastToday] = await db
        .select({ type: studentAccessLog.type, occurredAt: studentAccessLog.occurredAt })
        .from(studentAccessLog)
        .where(
          and(
            eq(studentAccessLog.schoolId, schoolId),
            eq(studentAccessLog.studentId, row.studentId),
            gte(studentAccessLog.occurredAt, brazilStartOfDay(now)),
          ),
        )
        .orderBy(desc(studentAccessLog.occurredAt))
        .limit(1)

      if (lastToday && now.getTime() - lastToday.occurredAt.getTime() <= 3 * 60_000) {
        const lastType = lastToday.type === 'SAIDA' ? 'SAIDA' : 'ENTRADA'
        return {
          ok: true,
          status: 'DUPLICATE',
          type: lastType,
          studentId: row.studentId,
          studentName,
          registrationCode: row.registrationCode,
          className: row.className,
          occurredAt: lastToday.occurredAt.toISOString(),
          message: `${lastType === 'ENTRADA' ? 'Entrada' : 'Saída'} de ${studentName} já registrada há menos de 3 minutos.`,
        }
      }
      type = lastToday?.type === 'ENTRADA' ? 'SAIDA' : 'ENTRADA'
    } else {
      type = mode
      const [recent] = await db
        .select({ id: studentAccessLog.id, occurredAt: studentAccessLog.occurredAt })
        .from(studentAccessLog)
        .where(
          and(
            eq(studentAccessLog.schoolId, schoolId),
            eq(studentAccessLog.studentId, row.studentId),
            eq(studentAccessLog.type, type),
            gte(studentAccessLog.occurredAt, since),
          ),
        )
        .orderBy(desc(studentAccessLog.occurredAt))
        .limit(1)
      if (recent) {
        return {
          ok: true,
          status: 'DUPLICATE',
          type,
          studentId: row.studentId,
          studentName,
          registrationCode: row.registrationCode,
          className: row.className,
          occurredAt: recent.occurredAt.toISOString(),
          message: `${type === 'ENTRADA' ? 'Entrada' : 'Saída'} de ${studentName} já registrada há menos de 3 minutos.`,
        }
      }
    }

    const cameraLabel = input.cameraLabel?.trim().slice(0, 120) || null

    await db.insert(studentAccessLog).values({
      schoolId,
      studentId: row.studentId,
      deviceId: validDeviceId,
      method: 'QR_CAMERA',
      type,
      occurredAt: now,
      metadata: {
        source: 'passport_camera_station',
        mode,
        cameraLabel,
        deviceName,
        byUserId: userId,
      },
    })

    await db.insert(passportVerification).values({
      schoolId,
      studentId: row.studentId,
      verifierUserId: userId,
      status: 'VALID',
    })

    const guardians = await db
      .select({ userId: parent.userId })
      .from(studentParent)
      .innerJoin(parent, and(eq(parent.id, studentParent.parentId), eq(parent.schoolId, schoolId), isNull(parent.deletedAt)))
      .where(eq(studentParent.studentId, row.studentId))
    const recipients = [...new Set(guardians.map((g) => g.userId).filter((v): v is string => Boolean(v)))]
    if (recipients.length) {
      await db.insert(notification).values(
        recipients.map((recipientId) => ({
          userId: recipientId,
          schoolId,
          title: type === 'ENTRADA' ? `Entrada registrada: ${studentName}` : `Saída registrada: ${studentName}`,
          body: `${type === 'ENTRADA' ? 'Chegada' : 'Saída'} pela portaria (câmera / QR Code da carteirinha${deviceName ? ` · ${deviceName}` : ''}).`,
          href: '/family/access',
        })),
      )
    }

    await recordAudit({
      action: 'access.camera_qr_logged',
      entityType: 'student_access_log',
      entityId: row.studentId,
      schoolId,
      actorUserId: userId,
      metadata: { type, mode, deviceId: validDeviceId, cameraLabel },
    })

    revalidatePath('/school/passport')
    revalidatePath('/school/access')
    revalidatePath('/family/access')

    return {
      ok: true,
      status: 'RECORDED',
      type,
      studentId: row.studentId,
      studentName,
      registrationCode: row.registrationCode,
      className: row.className,
      occurredAt: now.toISOString(),
      notifiedGuardians: recipients.length,
      message: `${type === 'ENTRADA' ? 'Entrada' : 'Saída'} registrada para ${studentName}.`,
    }
  } catch (error) {
    logger.error('passport.camera_access_failed', { error })
    return { ok: false, status: 'ERROR', message: 'Não foi possível registrar o acesso. Tente novamente.' }
  }
}
