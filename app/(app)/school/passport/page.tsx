import type { Metadata } from 'next'
import Link from 'next/link'
import { and, asc, desc, eq, gte, isNull, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { academicYear, accessDevice, enrollment, schoolClass, student, studentAccessLog } from '@/lib/db/schema'
import { issuePassport, revokePassport } from '@/app/actions/passport'
import { ActionForm } from '@/components/school/action-form'
import { BackLink } from '@/components/school/form-fields'
import { PassportCameraStation } from '@/components/school/passport-camera-station'
import { Card, CardHeader, EmptyState, PageTitle } from '@/components/ui/card'
import { localDate } from '@/lib/calendar'
import { requireSchoolPage } from '@/lib/school-page'
import { can } from '@/lib/rbac'

export const metadata: Metadata = { title: 'Carteirinhas e Câmeras' }

export default async function SchoolPassportPage() {
  const { schoolId, role } = await requireSchoolPage('school:view_access')
  const canManage = can(role, 'school:manage_access')
  const todayStart = new Date(`${localDate(new Date())}T00:00:00-03:00`)

  const [roster, devices, todayLogs, presentRows] = await Promise.all([
    db
      .select({
        id: student.id,
        fullName: student.fullName,
        socialName: student.socialName,
        registrationCode: student.registrationCode,
        passportActive: student.passportActive,
        passportUpdatedAt: student.passportUpdatedAt,
        className: schoolClass.name,
        year: academicYear.year,
      })
      .from(student)
      .leftJoin(enrollment, and(eq(enrollment.studentId, student.id), eq(enrollment.status, 'ACTIVE')))
      .leftJoin(schoolClass, eq(schoolClass.id, enrollment.classId))
      .leftJoin(academicYear, eq(academicYear.id, schoolClass.academicYearId))
      .where(and(eq(student.schoolId, schoolId), isNull(student.deletedAt)))
      .orderBy(asc(student.fullName)),
    db
      .select({
        id: accessDevice.id,
        name: accessDevice.name,
        location: accessDevice.location,
        isActive: accessDevice.isActive,
        lastSeenAt: accessDevice.lastSeenAt,
      })
      .from(accessDevice)
      .where(and(eq(accessDevice.schoolId, schoolId), isNull(accessDevice.deletedAt)))
      .orderBy(desc(accessDevice.createdAt)),
    db
      .select({
        id: studentAccessLog.id,
        occurredAt: studentAccessLog.occurredAt,
        type: studentAccessLog.type,
        method: studentAccessLog.method,
        studentName: student.fullName,
        socialName: student.socialName,
        deviceName: accessDevice.name,
      })
      .from(studentAccessLog)
      .innerJoin(student, and(eq(student.id, studentAccessLog.studentId), eq(student.schoolId, schoolId)))
      .leftJoin(accessDevice, and(eq(accessDevice.id, studentAccessLog.deviceId), eq(accessDevice.schoolId, schoolId)))
      .where(and(eq(studentAccessLog.schoolId, schoolId), gte(studentAccessLog.occurredAt, todayStart)))
      .orderBy(desc(studentAccessLog.occurredAt))
      .limit(30),
    db
      .select({
        studentId: studentAccessLog.studentId,
        lastType: sql<string>`(array_agg(${studentAccessLog.type} order by ${studentAccessLog.occurredAt} desc))[1]`,
      })
      .from(studentAccessLog)
      .where(and(eq(studentAccessLog.schoolId, schoolId), gte(studentAccessLog.occurredAt, todayStart)))
      .groupBy(studentAccessLog.studentId),
  ])

  const presentCount = presentRows.filter((r) => r.lastType === 'ENTRADA').length

  return (
    <>
      <BackLink href="/school">Escola</BackLink>
      <PageTitle
        title="Carteirinhas, QR Code e Câmeras"
        description="Emissão do Passaporte Educacional com QR Code, conexão com câmeras da portaria e registro automático de entrada e saída."
      />

      <PassportCameraStation
        canManage={canManage}
        devices={devices.map((d) => ({
          id: d.id,
          name: d.name,
          location: d.location,
          isActive: d.isActive,
          lastSeenAt: d.lastSeenAt ? d.lastSeenAt.toISOString() : null,
        }))}
        initialLogs={todayLogs.map((l) => ({
          id: l.id,
          studentName: l.socialName || l.studentName,
          type: l.type,
          method: l.method,
          deviceName: l.deviceName,
          occurredAt: l.occurredAt.toISOString(),
        }))}
        presentCount={presentCount}
      />

      <Card>
        <CardHeader
          title="Carteirinhas / Passaportes por aluno"
          description="Emitir gera um novo QR Code (o anterior deixa de valer). Revogar desativa imediatamente na portaria."
        />
        {roster.length === 0 ? (
          <EmptyState title="Nenhum aluno cadastrado" description="Cadastre alunos para emitir as carteirinhas." />
        ) : (
          <ul className="divide-y divide-border border-t border-border">
            {roster.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <div>
                  <p className="font-semibold">{s.socialName || s.fullName}</p>
                  <p className="text-xs text-muted-foreground">
                    Matrícula {s.registrationCode ?? '—'}
                    {s.className ? ` · ${s.className} (${s.year ?? '—'})` : ' · Sem turma ativa'} ·{' '}
                    {s.passportActive ? (
                      <span className="font-semibold text-primary">Carteirinha ativa</span>
                    ) : (
                      'Sem carteirinha ativa'
                    )}
                    {s.passportUpdatedAt ? ` · atualizado em ${s.passportUpdatedAt.toLocaleDateString('pt-BR')}` : ''}
                  </p>
                </div>
                {canManage ? (
                  <div className="flex items-center gap-2">
                    <ActionForm action={issuePassport} submitLabel="Emitir" className="p-0">
                      <input type="hidden" name="studentId" value={s.id} />
                    </ActionForm>
                    {s.passportActive ? (
                      <ActionForm action={revokePassport} submitLabel="Revogar" className="p-0">
                        <input type="hidden" name="studentId" value={s.id} />
                      </ActionForm>
                    ) : null}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Validar passaporte (consulta rápida)" description="Consulte a autenticidade da carteirinha sem registrar entrada/saída ou abra o painel completo da portaria.">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-4 text-sm">
          <p className="text-muted-foreground">A validação registra quem conferiu e quando (auditoria).</p>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/school/access"
              className="rounded-full border border-border px-4 py-2 text-xs font-bold transition-colors hover:bg-muted"
            >
              Abrir portaria completa
            </Link>
            <Link
              href="/school/passport/verify"
              className="rounded-full bg-primary px-4 py-2 text-xs font-bold text-primary-foreground transition-opacity hover:opacity-90"
            >
              Abrir validador
            </Link>
          </div>
        </div>
      </Card>
    </>
  )
}
