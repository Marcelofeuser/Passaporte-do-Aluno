import { NextResponse } from 'next/server'
import { createHash } from 'node:crypto'
import { and, desc, eq, gte, isNull } from 'drizzle-orm'
import { localDate } from '@/lib/calendar'
import { db } from '@/lib/db'
import { accessDevice, notification, parent, passportVerification, student, studentAccessLog, studentCredential, studentParent } from '@/lib/db/schema'
import { logger } from '@/lib/logger'

function extractPassportToken(raw: string) {
  return raw.trim().replace(/^.*[?&]token=/, '')
}

function brazilStartOfDay(now = new Date()) {
  return new Date(`${localDate(now)}T00:00:00-03:00`)
}

/**
 * Webhook da portaria (Fase 8 + Câmeras QR Code). Única superfície pública do módulo:
 * autentica-se pela deviceKey (hash SHA-256), sem sessão de usuário.
 * Payload: { deviceKey, identifier, method?, type }
 * - method: 'NFC' | 'FACIAL' | 'QR_CAMERA' (padrão 'NFC')
 * - identifier: UID NFC, facialProfileId ou token/URL do QR Code da carteirinha
 * - type: 'ENTRADA' | 'SAIDA' | 'AUTO'
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => null)) as
      | { deviceKey?: unknown; identifier?: unknown; method?: unknown; type?: unknown }
      | null
    const deviceKey = typeof body?.deviceKey === 'string' ? body.deviceKey : ''
    const identifier = typeof body?.identifier === 'string' ? body.identifier.trim() : ''
    const method = body?.method === 'FACIAL' ? 'FACIAL' : body?.method === 'QR_CAMERA' ? 'QR_CAMERA' : 'NFC'
    const requestedType = body?.type

    if (!deviceKey || !identifier || (requestedType !== 'ENTRADA' && requestedType !== 'SAIDA' && requestedType !== 'AUTO')) {
      return NextResponse.json({ ok: false, error: 'Parâmetros inválidos' }, { status: 400 })
    }

    // 1. Autentica o dispositivo pela key hasheada.
    const deviceKeyHash = createHash('sha256').update(deviceKey).digest('hex')
    const [device] = await db
      .select({ id: accessDevice.id, schoolId: accessDevice.schoolId, name: accessDevice.name })
      .from(accessDevice)
      .where(and(eq(accessDevice.deviceKeyHash, deviceKeyHash), eq(accessDevice.isActive, true), isNull(accessDevice.deletedAt)))
      .limit(1)
    if (!device) {
      return NextResponse.json({ ok: false, error: 'Dispositivo não autorizado' }, { status: 401 })
    }
    await db.update(accessDevice).set({ lastSeenAt: new Date() }).where(eq(accessDevice.id, device.id))

    // 2. Resolve o aluno (QR_CAMERA por passportToken; FACIAL por facialProfileId; NFC por nfcCardUid).
    let studentId: string
    let name: string
    let normalizedIdentifier = identifier

    if (method === 'QR_CAMERA') {
      const cleanToken = extractPassportToken(identifier)
      normalizedIdentifier = cleanToken
      if (cleanToken.length < 16) {
        return NextResponse.json({ ok: false, error: 'Código da carteirinha inválido' }, { status: 400 })
      }
      const [studentRow] = await db
        .select({
          id: student.id,
          schoolId: student.schoolId,
          fullName: student.fullName,
          socialName: student.socialName,
          passportActive: student.passportActive,
        })
        .from(student)
        .where(and(eq(student.passportToken, cleanToken), eq(student.schoolId, device.schoolId), isNull(student.deletedAt)))
        .limit(1)
      if (!studentRow) {
        return NextResponse.json({ ok: false, error: 'Carteirinha não encontrada nesta escola' }, { status: 404 })
      }
      if (!studentRow.passportActive) {
        await db.insert(passportVerification).values({
          schoolId: device.schoolId,
          studentId: studentRow.id,
          verifierUserId: `device:${device.id}`,
          status: 'REVOKED',
        })
        return NextResponse.json({ ok: false, error: 'Carteirinha revogada pela escola' }, { status: 403 })
      }
      studentId = studentRow.id
      name = studentRow.socialName || studentRow.fullName || 'Aluno'
    } else {
      const [credential] = await db
        .select({ studentId: studentCredential.studentId, schoolId: studentCredential.schoolId, isActive: studentCredential.isActive })
        .from(studentCredential)
        .where(
          method === 'FACIAL' ? eq(studentCredential.facialProfileId, identifier) : eq(studentCredential.nfcCardUid, identifier),
        )
        .limit(1)
      if (!credential || !credential.isActive || credential.schoolId !== device.schoolId) {
        return NextResponse.json({ ok: false, error: 'Credencial não encontrada' }, { status: 404 })
      }
      const [studentRow] = await db
        .select({ fullName: student.fullName, socialName: student.socialName })
        .from(student)
        .where(and(eq(student.schoolId, device.schoolId), eq(student.id, credential.studentId), isNull(student.deletedAt)))
        .limit(1)
      if (!studentRow) {
        return NextResponse.json({ ok: false, error: 'Aluno não encontrado' }, { status: 404 })
      }
      studentId = credential.studentId
      name = studentRow.socialName || studentRow.fullName || 'Aluno'
    }

    // 3. Resolve tipo (AUTO alterna Entrada/Saída com base na última passagem do dia).
    let type: 'ENTRADA' | 'SAIDA'
    if (requestedType === 'AUTO') {
      const [lastToday] = await db
        .select({ type: studentAccessLog.type, occurredAt: studentAccessLog.occurredAt })
        .from(studentAccessLog)
        .where(
          and(
            eq(studentAccessLog.schoolId, device.schoolId),
            eq(studentAccessLog.studentId, studentId),
            gte(studentAccessLog.occurredAt, brazilStartOfDay()),
          ),
        )
        .orderBy(desc(studentAccessLog.occurredAt))
        .limit(1)
      // Se houve passagem há menos de 3 min em modo AUTO, trata como duplicata sem inverter o tipo.
      if (lastToday && Date.now() - lastToday.occurredAt.getTime() <= 3 * 60_000) {
        return NextResponse.json({ ok: true, duplicate: true, student: name, type: lastToday.type, method })
      }
      type = lastToday?.type === 'ENTRADA' ? 'SAIDA' : 'ENTRADA'
    } else {
      type = requestedType
    }

    // 4. Anti-duplicidade: mesmo aluno + mesmo tipo em <= 3 min é idempotente.
    const since = new Date(Date.now() - 3 * 60_000)
    const [recent] = await db
      .select({ id: studentAccessLog.id })
      .from(studentAccessLog)
      .where(
        and(
          eq(studentAccessLog.schoolId, device.schoolId),
          eq(studentAccessLog.studentId, studentId),
          eq(studentAccessLog.type, type),
          gte(studentAccessLog.occurredAt, since),
        ),
      )
      .orderBy(desc(studentAccessLog.occurredAt))
      .limit(1)
    if (recent) {
      return NextResponse.json({ ok: true, duplicate: true, student: name, type, method })
    }

    // 5. Registra o acesso (e verificação do passaporte se for leitura via QR_CAMERA).
    const occurredAt = new Date()
    await db.insert(studentAccessLog).values({
      schoolId: device.schoolId,
      studentId,
      deviceId: device.id,
      method,
      type,
      occurredAt,
      metadata: { identifier: normalizedIdentifier, mode: requestedType, deviceName: device.name },
    })
    if (method === 'QR_CAMERA') {
      await db.insert(passportVerification).values({
        schoolId: device.schoolId,
        studentId,
        verifierUserId: `device:${device.id}`,
        status: 'VALID',
      })
    }

    // 6. Notifica os responsáveis vinculados.
    const guardians = await db
      .select({ userId: parent.userId })
      .from(studentParent)
      .innerJoin(parent, and(eq(parent.id, studentParent.parentId), eq(parent.schoolId, device.schoolId), isNull(parent.deletedAt)))
      .where(eq(studentParent.studentId, studentId))
    const recipients = [...new Set(guardians.map((g) => g.userId).filter((v): v is string => Boolean(v)))]
    const methodLabel =
      method === 'FACIAL' ? 'biometria facial' : method === 'QR_CAMERA' ? 'câmera / QR Code da carteirinha' : 'carteirinha NFC'
    if (recipients.length) {
      await db.insert(notification).values(
        recipients.map((userId) => ({
          userId,
          schoolId: device.schoolId,
          title: type === 'ENTRADA' ? `Entrada registrada: ${name}` : `Saída registrada: ${name}`,
          body: `${type === 'ENTRADA' ? 'Chegada' : 'Saída'} pela portaria (${methodLabel} · ${device.name}).`,
          href: '/family/access',
        })),
      )
    }

    return NextResponse.json({ ok: true, student: name, type, method, occurredAt: occurredAt.toISOString() })
  } catch (error) {
    logger.error('access.webhook_failed', { error })
    return NextResponse.json({ ok: false, error: 'Erro interno do servidor' }, { status: 500 })
  }
}
