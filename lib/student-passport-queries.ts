import { and, asc, desc, eq, inArray, isNull, ne } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  academicHistory,
  academicYear,
  assessment,
  assessmentScore,
  attendanceRecord,
  attendanceSession,
  enrollment,
  occurrence,
  occurrenceType,
  school,
  schoolClass,
  schoolMembership,
  student,
  studentAchievement,
  studentDocument,
  studentPassport,
  studentTransfer,
  subject,
  teacher,
} from '@/lib/db/schema'
import { achievementCategoryLabel } from '@/lib/achievements'
import { fileUrl } from '@/lib/storage'
import { DOCUMENT_KINDS } from '@/lib/validation'

export type TermNumber = 1 | 2 | 3 | 4

export type PassportAttendanceBucket = {
  present: number
  absent: number
  late: number
  justified: number
}

export type PassportSubjectRow = {
  id: string
  subjectName: string
  teacherName: string | null
  terms: Record<TermNumber, number | null>
  average: number | null
  assessments: Array<{
    id: string
    term: TermNumber
    title: string
    dateLabel: string
    score: number | null
    maxScore: number
    note: string | null
  }>
}

export type PassportYear = {
  id: string
  year: number
  grade: string
  className: string | null
  status: string
  statusLabel: string
  isCurrentYear: boolean
  resultLabel: string | null
  finalAverage: number | null
  attendancePct: number | null
  notes: string | null
  subjects: PassportSubjectRow[]
  attendance: PassportAttendanceBucket & {
    pct: number | null
    byTerm: Record<TermNumber, PassportAttendanceBucket>
  }
  achievements: Array<{
    id: string
    category: string
    categoryLabel: string
    title: string
    description: string
    dateLabel: string
  }>
  occurrences: Array<{
    id: string
    dateLabel: string
    term: TermNumber
    severity: string
    typeName: string
    isPositive: boolean
    description: string
    status: string
  }>
  documents: Array<{
    id: string
    dateLabel: string
    label: string
    kindLabel: string
    href: string
  }>
}

export type PassportTransferEvent = {
  id: string
  direction: 'IN' | 'OUT'
  schoolName: string
  dateLabel: string
}

export type PassportPeriod = {
  id: string
  schoolId: string
  schoolName: string
  cityState: string | null
  yearRangeLabel: string
  startsOnLabel: string
  endsOnLabel: string | null
  current: boolean
  summary: {
    totalYears: number
    averageScore: number | null
    attendancePct: number | null
    totalAchievements: number
    totalAbsences: number
  }
  transfers: PassportTransferEvent[]
  years: PassportYear[]
}

function formatHistoryDate(value: string | Date | null | undefined) {
  if (!value) return '—'
  const date = value instanceof Date ? value : new Date(`${value.slice(0, 10)}T00:00:00Z`)
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

function clampTerm(term: number | null | undefined): TermNumber {
  if (term === 1 || term === 2 || term === 3 || term === 4) return term
  return 1
}

function enrollmentLabel(value: string) {
  if (value === 'ACTIVE') return 'Em andamento'
  if (value === 'TRANSFERRED') return 'Transferida'
  if (value === 'COMPLETED') return 'Concluída'
  if (value === 'CANCELLED') return 'Cancelada'
  return value
}

function resultLabel(value: string | null | undefined) {
  if (!value) return null
  if (value === 'APPROVED') return 'Aprovado'
  if (value === 'FAILED') return 'Reprovado'
  if (value === 'TRANSFERRED') return 'Transferido'
  if (value === 'IN_PROGRESS') return 'Em andamento'
  return value
}

function emptyBucket(): PassportAttendanceBucket {
  return { present: 0, absent: 0, late: 0, justified: 0 }
}

function calcAttendancePct(bucket: PassportAttendanceBucket): number | null {
  const total = bucket.present + bucket.absent + bucket.late + bucket.justified
  if (total === 0) return null
  return Math.round(((bucket.present + bucket.late + bucket.justified) / total) * 1000) / 10
}

function round1(value: number) {
  return Math.round(value * 10) / 10
}

export async function listTransferSchools(currentSchoolId: string) {
  return db
    .selectDistinct({ id: school.id, name: school.name })
    .from(school)
    .innerJoin(schoolMembership, eq(schoolMembership.schoolId, school.id))
    .where(
      and(
        ne(school.id, currentSchoolId),
        isNull(school.deletedAt),
        isNull(schoolMembership.deletedAt),
        inArray(schoolMembership.role, ['SCHOOL_ADMIN', 'COORDINATOR']),
      ),
    )
    .orderBy(asc(school.name))
}

export async function getIncomingStudentTransfers(schoolId: string) {
  const rows = await db
    .select({
      id: studentTransfer.id,
      studentName: student.socialName,
      fullName: student.fullName,
      sourceSchoolName: school.name,
      requestedAt: studentTransfer.requestedAt,
    })
    .from(studentTransfer)
    .innerJoin(student, and(eq(student.id, studentTransfer.fromStudentId), eq(student.schoolId, studentTransfer.fromSchoolId)))
    .innerJoin(school, eq(school.id, studentTransfer.fromSchoolId))
    .where(and(eq(studentTransfer.toSchoolId, schoolId), eq(studentTransfer.status, 'PENDING')))
    .orderBy(desc(studentTransfer.requestedAt))
    .limit(100)

  return rows.map((row) => ({
    id: row.id,
    studentName: row.studentName ?? row.fullName,
    sourceSchoolName: row.sourceSchoolName,
    requestedAt: row.requestedAt,
  }))
}

export async function getStudentPassportHistory(
  schoolId: string,
  studentId: string,
  includeTransferSchools = false,
) {
  const [localProfile] = await db
    .select({ passportId: student.passportId })
    .from(student)
    .where(and(eq(student.id, studentId), eq(student.schoolId, schoolId), isNull(student.deletedAt)))
    .limit(1)
  if (!localProfile?.passportId) return null

  const [passport] = await db
    .select()
    .from(studentPassport)
    .where(eq(studentPassport.id, localProfile.passportId))
    .limit(1)
  if (!passport) return null

  const isCurrentSchool = passport.currentSchoolId === schoolId && passport.currentStudentId === studentId
  const profiles = await db
    .select({
      id: student.id,
      schoolId: student.schoolId,
      createdAt: student.createdAt,
      schoolName: school.name,
      city: school.addressCity,
      state: school.addressState,
    })
    .from(student)
    .innerJoin(school, eq(school.id, student.schoolId))
    .where(
      isCurrentSchool
        ? eq(student.passportId, localProfile.passportId)
        : and(eq(student.id, studentId), eq(student.schoolId, schoolId)),
    )
    .orderBy(asc(student.createdAt))

  const studentIds = profiles.map((profile) => profile.id)
  if (studentIds.length === 0) return null

  const transferFilters = [eq(studentTransfer.passportId, localProfile.passportId), eq(studentTransfer.status, 'ACCEPTED')]
  if (!isCurrentSchool) transferFilters.push(eq(studentTransfer.fromSchoolId, schoolId))

  const [enrollments, historyRows, documents, scores, attendanceRows, achievements, occurrences, transfers] =
    await Promise.all([
      db
        .select({
          id: enrollment.id,
          studentId: enrollment.studentId,
          schoolId: enrollment.schoolId,
          academicYearId: enrollment.academicYearId,
          enrolledOn: enrollment.enrolledOn,
          statusChangedOn: enrollment.statusChangedOn,
          statusNote: enrollment.statusNote,
          grade: enrollment.grade,
          status: enrollment.status,
          year: academicYear.year,
          isCurrentYear: academicYear.isCurrent,
          className: schoolClass.name,
        })
        .from(enrollment)
        .innerJoin(student, and(eq(student.id, enrollment.studentId), eq(student.schoolId, enrollment.schoolId)))
        .innerJoin(academicYear, and(eq(academicYear.id, enrollment.academicYearId), eq(academicYear.schoolId, enrollment.schoolId)))
        .leftJoin(schoolClass, and(eq(schoolClass.id, enrollment.classId), eq(schoolClass.schoolId, enrollment.schoolId)))
        .where(inArray(student.id, studentIds))
        .orderBy(desc(academicYear.year), desc(enrollment.enrolledOn)),
      db
        .select({
          studentId: academicHistory.studentId,
          academicYearId: academicHistory.academicYearId,
          result: academicHistory.result,
          finalAverage: academicHistory.finalAverage,
          attendanceRate: academicHistory.attendanceRate,
          notes: academicHistory.notes,
        })
        .from(academicHistory)
        .where(inArray(academicHistory.studentId, studentIds)),
      db
        .select({
          id: studentDocument.id,
          studentId: studentDocument.studentId,
          kind: studentDocument.kind,
          label: studentDocument.label,
          pathname: studentDocument.pathname,
          createdAt: studentDocument.createdAt,
        })
        .from(studentDocument)
        .innerJoin(student, and(eq(student.id, studentDocument.studentId), eq(student.schoolId, studentDocument.schoolId)))
        .where(and(inArray(student.id, studentIds), isNull(studentDocument.deletedAt)))
        .orderBy(desc(studentDocument.createdAt))
        .limit(300),
      db
        .select({
          id: assessmentScore.id,
          studentId: assessmentScore.studentId,
          enrollmentId: assessmentScore.enrollmentId,
          score: assessmentScore.score,
          note: assessmentScore.note,
          title: assessment.title,
          term: assessment.term,
          heldOn: assessment.heldOn,
          maxScore: assessment.maxScore,
          subjectId: assessment.subjectId,
          subjectName: subject.name,
          teacherName: teacher.fullName,
        })
        .from(assessmentScore)
        .innerJoin(student, and(eq(student.id, assessmentScore.studentId), eq(student.schoolId, assessmentScore.schoolId)))
        .innerJoin(assessment, and(eq(assessment.id, assessmentScore.assessmentId), eq(assessment.schoolId, assessmentScore.schoolId)))
        .leftJoin(subject, and(eq(subject.id, assessment.subjectId), eq(subject.schoolId, assessment.schoolId)))
        .leftJoin(teacher, and(eq(teacher.id, assessment.teacherId), eq(teacher.schoolId, assessment.schoolId)))
        .where(inArray(student.id, studentIds))
        .orderBy(asc(assessment.term), asc(assessment.heldOn))
        .limit(1000),
      db
        .select({
          studentId: attendanceRecord.studentId,
          enrollmentId: attendanceRecord.enrollmentId,
          status: attendanceRecord.status,
          term: attendanceSession.term,
          lessons: attendanceSession.lessons,
        })
        .from(attendanceRecord)
        .innerJoin(student, and(eq(student.id, attendanceRecord.studentId), eq(student.schoolId, attendanceRecord.schoolId)))
        .innerJoin(attendanceSession, and(eq(attendanceSession.id, attendanceRecord.sessionId), eq(attendanceSession.schoolId, attendanceRecord.schoolId)))
        .where(inArray(student.id, studentIds)),
      db
        .select({
          id: studentAchievement.id,
          studentId: studentAchievement.studentId,
          category: studentAchievement.category,
          title: studentAchievement.title,
          description: studentAchievement.description,
          achievedOn: studentAchievement.achievedOn,
        })
        .from(studentAchievement)
        .where(inArray(studentAchievement.studentId, studentIds))
        .orderBy(desc(studentAchievement.achievedOn)),
      db
        .select({
          id: occurrence.id,
          studentId: occurrence.studentId,
          enrollmentId: occurrence.enrollmentId,
          occurredOn: occurrence.occurredOn,
          term: occurrence.term,
          severity: occurrence.severity,
          description: occurrence.description,
          status: occurrence.status,
          typeName: occurrenceType.name,
          isPositive: occurrenceType.isPositive,
        })
        .from(occurrence)
        .innerJoin(occurrenceType, eq(occurrenceType.id, occurrence.typeId))
        .where(and(inArray(occurrence.studentId, studentIds), isNull(occurrence.deletedAt)))
        .orderBy(desc(occurrence.occurredOn))
        .limit(200),
      db
        .select({
          id: studentTransfer.id,
          fromSchoolId: studentTransfer.fromSchoolId,
          toSchoolId: studentTransfer.toSchoolId,
          fromStudentId: studentTransfer.fromStudentId,
          toStudentId: studentTransfer.toStudentId,
          resolvedAt: studentTransfer.resolvedAt,
        })
        .from(studentTransfer)
        .where(and(...transferFilters))
        .orderBy(asc(studentTransfer.resolvedAt)),
    ])

  const schoolNameById = new Map(profiles.map((p) => [p.schoolId, p.schoolName]))
  const otherSchoolIds = [...new Set(transfers.flatMap((t) => [t.fromSchoolId, t.toSchoolId]))].filter(
    (id) => !schoolNameById.has(id),
  )
  if (otherSchoolIds.length > 0) {
    const otherSchools = await db.select({ id: school.id, name: school.name }).from(school).where(inArray(school.id, otherSchoolIds))
    for (const s of otherSchools) schoolNameById.set(s.id, s.name)
  }

  const historyByKey = new Map(historyRows.map((h) => [`${h.studentId}:${h.academicYearId}`, h]))

  const periods: PassportPeriod[] = profiles.map((profile) => {
    const profileEnrollments = enrollments.filter((e) => e.studentId === profile.id)
    const profileDocs = documents.filter((d) => d.studentId === profile.id)
    const profileAchievements = achievements.filter((a) => a.studentId === profile.id)
    const profileOccurrences = occurrences.filter((o) => o.studentId === profile.id)

    const years: PassportYear[] = profileEnrollments.map((enr) => {
      const hist = historyByKey.get(`${profile.id}:${enr.academicYearId}`)
      const enrScores = scores.filter((s) => s.enrollmentId === enr.id)
      const enrAttendance = attendanceRows.filter((a) => a.enrollmentId === enr.id)

      // Agrupar notas por disciplina e bimestre
      const subjectMap = new Map<
        string,
        {
          id: string
          subjectName: string
          teacherName: string | null
          termBuckets: Record<TermNumber, number[]>
          assessments: PassportSubjectRow['assessments']
        }
      >()

      for (const s of enrScores) {
        const key = s.subjectId ?? s.subjectName ?? 'geral'
        const existing = subjectMap.get(key) ?? {
          id: key,
          subjectName: s.subjectName ?? 'Disciplina',
          teacherName: s.teacherName ?? null,
          termBuckets: { 1: [], 2: [], 3: [], 4: [] },
          assessments: [],
        }
        const term = clampTerm(s.term)
        if (!existing.teacherName && s.teacherName) existing.teacherName = s.teacherName
        if (s.score !== null) existing.termBuckets[term].push(Number(s.score))
        existing.assessments.push({
          id: s.id,
          term,
          title: s.title,
          dateLabel: formatHistoryDate(s.heldOn),
          score: s.score !== null ? Number(s.score) : null,
          maxScore: Number(s.maxScore),
          note: s.note,
        })
        subjectMap.set(key, existing)
      }

      const subjects: PassportSubjectRow[] = [...subjectMap.values()]
        .map((sub) => {
          const terms: Record<TermNumber, number | null> = { 1: null, 2: null, 3: null, 4: null }
          const termAvgs: number[] = []
          for (const t of [1, 2, 3, 4] as const) {
            const vals = sub.termBuckets[t]
            if (vals.length > 0) {
              const avg = round1(vals.reduce((a, b) => a + b, 0) / vals.length)
              terms[t] = avg
              termAvgs.push(avg)
            }
          }
          const average = termAvgs.length > 0 ? round1(termAvgs.reduce((a, b) => a + b, 0) / termAvgs.length) : null
          return {
            id: sub.id,
            subjectName: sub.subjectName,
            teacherName: sub.teacherName,
            terms,
            average,
            assessments: sub.assessments,
          }
        })
        .sort((a, b) => a.subjectName.localeCompare(b.subjectName, 'pt-BR'))

      // Agrupar frequência por bimestre + total
      const totalAtt = emptyBucket()
      const byTerm: Record<TermNumber, PassportAttendanceBucket> = {
        1: emptyBucket(),
        2: emptyBucket(),
        3: emptyBucket(),
        4: emptyBucket(),
      }
      for (const row of enrAttendance) {
        const term = clampTerm(row.term)
        const weight = Math.max(1, Number(row.lessons ?? 1))
        const st = row.status.toUpperCase()
        if (st === 'PRESENT') {
          totalAtt.present += weight
          byTerm[term].present += weight
        } else if (st === 'ABSENT') {
          totalAtt.absent += weight
          byTerm[term].absent += weight
        } else if (st === 'LATE') {
          totalAtt.late += 1
          byTerm[term].late += 1
        } else if (st === 'JUSTIFIED') {
          totalAtt.justified += weight
          byTerm[term].justified += weight
        }
      }

      const computedAttPct = calcAttendancePct(totalAtt)
      const subjectAverages = subjects.map((s) => s.average).filter((v): v is number => v !== null)
      const computedAvg =
        subjectAverages.length > 0
          ? round1(subjectAverages.reduce((a, b) => a + b, 0) / subjectAverages.length)
          : null

      const yearAchievements = profileAchievements
        .filter((a) => Number(a.achievedOn.slice(0, 4)) === enr.year)
        .map((a) => ({
          id: a.id,
          category: a.category,
          categoryLabel: achievementCategoryLabel(a.category),
          title: a.title,
          description: a.description,
          dateLabel: formatHistoryDate(a.achievedOn),
        }))

      const yearOccurrences = profileOccurrences
        .filter((o) => o.enrollmentId === enr.id || Number(o.occurredOn.slice(0, 4)) === enr.year)
        .map((o) => ({
          id: o.id,
          dateLabel: formatHistoryDate(o.occurredOn),
          term: clampTerm(o.term),
          severity: o.severity,
          typeName: o.typeName,
          isPositive: o.isPositive,
          description: o.description,
          status: o.status,
        }))

      const yearDocs = profileDocs
        .filter((d) => d.createdAt.getUTCFullYear() === enr.year)
        .map((d) => ({
          id: d.id,
          dateLabel: formatHistoryDate(d.createdAt),
          label: d.label,
          kindLabel: DOCUMENT_KINDS[d.kind as keyof typeof DOCUMENT_KINDS] ?? 'Documento escolar',
          href: fileUrl(d.pathname),
        }))

      return {
        id: enr.id,
        year: enr.year,
        grade: enr.grade,
        className: enr.className ?? null,
        status: enr.status,
        statusLabel: enrollmentLabel(enr.status),
        isCurrentYear: enr.isCurrentYear && enr.status === 'ACTIVE',
        resultLabel: resultLabel(hist?.result) ?? (enr.status === 'ACTIVE' ? 'Em andamento' : enrollmentLabel(enr.status)),
        finalAverage: hist?.finalAverage != null ? round1(Number(hist.finalAverage)) : computedAvg,
        attendancePct: hist?.attendanceRate != null ? round1(Number(hist.attendanceRate)) : computedAttPct,
        notes: hist?.notes ?? enr.statusNote ?? null,
        subjects,
        attendance: {
          ...totalAtt,
          pct: computedAttPct ?? (hist?.attendanceRate != null ? round1(Number(hist.attendanceRate)) : null),
          byTerm,
        },
        achievements: yearAchievements,
        occurrences: yearOccurrences,
        documents: yearDocs,
      }
    })

    const current = isCurrentSchool && profile.id === passport.currentStudentId
    const yearNumbers = years.map((y) => y.year).sort((a, b) => a - b)
    const yearRangeLabel =
      yearNumbers.length === 0
        ? 'Sem matrículas'
        : yearNumbers.length === 1
          ? String(yearNumbers[0])
          : `${yearNumbers[0]} – ${current ? 'Atual' : yearNumbers[yearNumbers.length - 1]}`

    const yearAvgs = years.map((y) => y.finalAverage).filter((v): v is number => v !== null)
    const yearAtts = years.map((y) => y.attendancePct).filter((v): v is number => v !== null)
    const totalAbsences = years.reduce((sum, y) => sum + y.attendance.absent, 0)

    const periodTransfers: PassportTransferEvent[] = []
    for (const tr of transfers) {
      if (tr.fromStudentId === profile.id) {
        periodTransfers.push({
          id: `out-${tr.id}`,
          direction: 'OUT',
          schoolName: schoolNameById.get(tr.toSchoolId) ?? 'Escola de destino',
          dateLabel: formatHistoryDate(tr.resolvedAt),
        })
      }
      if (tr.toStudentId === profile.id) {
        periodTransfers.push({
          id: `in-${tr.id}`,
          direction: 'IN',
          schoolName: schoolNameById.get(tr.fromSchoolId) ?? 'Escola de origem',
          dateLabel: formatHistoryDate(tr.resolvedAt),
        })
      }
    }

    const oldestEnrollment = [...profileEnrollments].sort((a, b) => a.year - b.year)[0]
    const cityState = profile.city && profile.state ? `${profile.city} - ${profile.state}` : profile.city ?? null

    return {
      id: profile.id,
      schoolId: profile.schoolId,
      schoolName: profile.schoolName,
      cityState,
      yearRangeLabel,
      startsOnLabel: formatHistoryDate(oldestEnrollment?.enrolledOn ?? profile.createdAt),
      endsOnLabel: current ? null : yearNumbers.length > 0 ? String(yearNumbers[yearNumbers.length - 1]) : null,
      current,
      summary: {
        totalYears: years.length,
        averageScore: yearAvgs.length > 0 ? round1(yearAvgs.reduce((a, b) => a + b, 0) / yearAvgs.length) : null,
        attendancePct: yearAtts.length > 0 ? round1(yearAtts.reduce((a, b) => a + b, 0) / yearAtts.length) : null,
        totalAchievements: profileAchievements.length,
        totalAbsences,
      },
      transfers: periodTransfers,
      years,
    }
  })

  // Escola mais recente / atual primeiro para facilitar leitura imediata!
  periods.reverse()

  const [pendingTransfer] = await db
    .select({ id: studentTransfer.id, destination: school.name })
    .from(studentTransfer)
    .innerJoin(school, eq(school.id, studentTransfer.toSchoolId))
    .where(
      and(
        eq(studentTransfer.passportId, localProfile.passportId),
        eq(studentTransfer.fromSchoolId, schoolId),
        eq(studentTransfer.fromStudentId, studentId),
        eq(studentTransfer.status, 'PENDING'),
      ),
    )
    .limit(1)

  return {
    isCurrentSchool,
    periods,
    transferPending: pendingTransfer ?? null,
    transferSchools: isCurrentSchool && includeTransferSchools ? await listTransferSchools(schoolId) : [],
  }
}
