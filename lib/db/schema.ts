import { sql } from 'drizzle-orm'
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

const tz = { withTimezone: true } as const

/* ---------- Better Auth (colunas camelCase, não renomear) ---------- */

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('emailVerified').notNull().default(false),
  twoFactorEnabled: boolean('twoFactorEnabled').notNull().default(false),
  image: text('image'),
  createdAt: timestamp('createdAt', tz).notNull().defaultNow(),
  updatedAt: timestamp('updatedAt', tz).notNull().defaultNow(),
})

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expiresAt', tz).notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('createdAt', tz).notNull().defaultNow(),
  updatedAt: timestamp('updatedAt', tz).notNull().defaultNow(),
  ipAddress: text('ipAddress'),
  userAgent: text('userAgent'),
  userId: text('userId')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
})

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('accountId').notNull(),
  providerId: text('providerId').notNull(),
  userId: text('userId')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('accessToken'),
  refreshToken: text('refreshToken'),
  idToken: text('idToken'),
  accessTokenExpiresAt: timestamp('accessTokenExpiresAt', tz),
  refreshTokenExpiresAt: timestamp('refreshTokenExpiresAt', tz),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('createdAt', tz).notNull().defaultNow(),
  updatedAt: timestamp('updatedAt', tz).notNull().defaultNow(),
})

export const twoFactor = pgTable('twoFactor', {
  id: text('id').primaryKey(),
  userId: text('userId').notNull().references(() => user.id, { onDelete: 'cascade' }),
  secret: text('secret').notNull(),
  backupCodes: text('backupCodes').notNull(),
  verified: boolean('verified').notNull().default(false),
  failedVerificationCount: integer('failedVerificationCount').notNull().default(0),
  lockedUntil: timestamp('lockedUntil', tz),
})

export const userSecurity = pgTable('user_security', {
  userId: text('user_id').primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  mustChangePassword: boolean('must_change_password').notNull().default(false),
  bootstrapPasswordIssuedAt: timestamp('bootstrap_password_issued_at', tz),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
})

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expiresAt', tz).notNull(),
  createdAt: timestamp('createdAt', tz).defaultNow(),
  updatedAt: timestamp('updatedAt', tz).defaultNow(),
})

/* ---------- Domínio escolar ---------- */

const address = () => ({
  addressZip: text('address_zip'),
  addressStreet: text('address_street'),
  addressNumber: text('address_number'),
  addressComplement: text('address_complement'),
  addressDistrict: text('address_district'),
  addressCity: text('address_city'),
  addressState: text('address_state'),
})

export const school = pgTable('school', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
  cnpj: text('cnpj'),
  email: text('email'),
  phone: text('phone'),
  legalName: text('legal_name'),
  inepCode: text('inep_code'),
  stateRegistration: text('state_registration'),
  directorName: text('director_name'),
  website: text('website'),
  ...address(),
  logoPathname: text('logo_pathname'),
  passingGrade: numeric('passing_grade', { precision: 4, scale: 2, mode: 'number' }).notNull().default(6),
  minAttendance: integer('min_attendance').notNull().default(75),
  lateAlertThreshold: integer('late_alert_threshold').notNull().default(3),
  libraryLoanDays: integer('library_loan_days').notNull().default(14),
  libraryMaxRenewals: integer('library_max_renewals').notNull().default(2),
  libraryMaxLoans: integer('library_max_loans').notNull().default(3),
  libraryFinePerDay: numeric('library_fine_per_day', { precision: 8, scale: 2, mode: 'number' }).notNull().default(0),
  libraryBlockOverdue: boolean('library_block_overdue').notNull().default(true),
  libraryDueAlertDays: integer('library_due_alert_days').notNull().default(2),
  occurrenceAlertThreshold: integer('occurrence_alert_threshold').notNull().default(3),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', tz),
})

export const schoolMembership = pgTable('school_membership', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull(),
  schoolId: uuid('school_id'),
  role: text('role').notNull(),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', tz),
})

export const academicYear = pgTable('academic_year', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  year: integer('year').notNull(),
  startsOn: date('starts_on').notNull(),
  endsOn: date('ends_on').notNull(),
  isCurrent: boolean('is_current').notNull().default(false),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', tz),
})

/* ---------- Calendário e atendimentos ---------- */

export const calendarEventType = pgTable('calendar_event_type', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  name: text('name').notNull(),
  color: text('color').notNull().default('BLUE'),
  audience: text('audience').notNull().default('ALL'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', tz),
})

export const calendarEvent = pgTable('calendar_event', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  typeId: uuid('type_id').notNull(),
  title: text('title').notNull(),
  description: text('description'),
  startsAt: timestamp('starts_at', tz).notNull(),
  endsAt: timestamp('ends_at', tz),
  location: text('location'),
  isSchoolDay: boolean('is_school_day').notNull().default(true),
  alertSentAt: timestamp('alert_sent_at', tz),
  createdBy: text('created_by'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', tz),
})

export const schoolDay = pgTable('school_day', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  day: date('day').notNull(),
  isSchoolDay: boolean('is_school_day').notNull(),
  reason: text('reason'),
  createdBy: text('created_by'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
})

export const appointmentSlot = pgTable('appointment_slot', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  teacherId: uuid('teacher_id'),
  startsAt: timestamp('starts_at', tz).notNull(),
  endsAt: timestamp('ends_at', tz).notNull(),
  capacity: integer('capacity').notNull().default(1),
  location: text('location'),
  notes: text('notes'),
  createdBy: text('created_by'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', tz),
})

export const appointment = pgTable('appointment', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  slotId: uuid('slot_id').notNull(),
  studentId: uuid('student_id').notNull(),
  bookedBy: text('booked_by').notNull(),
  status: text('status').notNull().default('BOOKED'),
  notes: text('notes'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
})

export const student = pgTable(
  'student',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    schoolId: uuid('school_id').notNull(),
    passportId: uuid('passport_id').notNull(),
    userId: text('user_id'),
    fullName: text('full_name').notNull(),
    socialName: text('social_name'),
    birthDate: date('birth_date'),
    registrationCode: text('registration_code'),
    sex: text('sex'),
    cpf: text('cpf'),
    photoPathname: text('photo_pathname'),
    email: text('email'),
    phone: text('phone'),
    ...address(),
    notes: text('notes'),
    /* Passaporte Educacional (QR de validação): token único e estado da carteirinha. */
    passportToken: text('passport_token').unique(),
    passportActive: boolean('passport_active').notNull().default(true),
    passportUpdatedAt: timestamp('passport_updated_at', tz).notNull().defaultNow(),
    createdAt: timestamp('created_at', tz).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', tz),
  },
  (t) => [
    index('idx_student_passport_id').on(t.passportId),
    uniqueIndex('idx_student_passport_school')
      .on(t.passportId, t.schoolId)
      .where(sql`${t.passportId} IS NOT NULL`),
  ],
)

export const studentPassport = pgTable(
  'student_passport',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    currentSchoolId: uuid('current_school_id').notNull(),
    currentStudentId: uuid('current_student_id').notNull(),
    createdAt: timestamp('created_at', tz).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
  },
  (t) => [
    index('idx_student_passport_current_school').on(t.currentSchoolId),
    index('idx_student_passport_current_student').on(t.currentStudentId),
  ],
)

export const studentTransfer = pgTable(
  'student_transfer',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    passportId: uuid('passport_id').notNull(),
    fromSchoolId: uuid('from_school_id').notNull(),
    toSchoolId: uuid('to_school_id').notNull(),
    fromStudentId: uuid('from_student_id').notNull(),
    toStudentId: uuid('to_student_id'),
    status: text('status').notNull().default('PENDING'),
    requestedBy: text('requested_by').notNull(),
    resolvedBy: text('resolved_by'),
    requestedAt: timestamp('requested_at', tz).notNull().defaultNow(),
    resolvedAt: timestamp('resolved_at', tz),
  },
  (t) => [
    index('idx_student_transfer_to_status').on(t.toSchoolId, t.status, t.requestedAt.desc()),
    index('idx_student_transfer_from_school').on(t.fromSchoolId, t.status),
    index('idx_student_transfer_passport').on(t.passportId, t.requestedAt.desc()),
    uniqueIndex('idx_student_transfer_one_pending_passport')
      .on(t.passportId)
      .where(sql`${t.status} = 'PENDING'`),
  ],
)

export const parent = pgTable('parent', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  userId: text('user_id'),
  fullName: text('full_name').notNull(),
  email: text('email'),
  phone: text('phone'),
  cpf: text('cpf'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', tz),
})

export const studentParent = pgTable(
  'student_parent',
  {
    studentId: uuid('student_id').notNull(),
    parentId: uuid('parent_id').notNull(),
    relationship: text('relationship').notNull(),
    createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.studentId, t.parentId] })],
)

export const teacher = pgTable('teacher', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  userId: text('user_id'),
  fullName: text('full_name').notNull(),
  email: text('email'),
  phone: text('phone'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', tz),
})

export const subject = pgTable('subject', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  name: text('name').notNull(),
  code: text('code'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', tz),
})

export const schoolClass = pgTable('class', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  academicYearId: uuid('academic_year_id').notNull(),
  name: text('name').notNull(),
  grade: text('grade').notNull(),
  shift: text('shift').notNull().default('MORNING'),
  homeroomTeacherId: uuid('homeroom_teacher_id'),
  capacity: integer('capacity'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', tz),
})

export const classSubject = pgTable('class_subject', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  classId: uuid('class_id').notNull(),
  subjectId: uuid('subject_id').notNull(),
  teacherId: uuid('teacher_id'),
  workloadHours: integer('workload_hours'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
})

export const teacherSubject = pgTable(
  'teacher_subject',
  {
    teacherId: uuid('teacher_id').notNull(),
    subjectId: uuid('subject_id').notNull(),
    schoolId: uuid('school_id').notNull(),
    createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.teacherId, t.subjectId] })],
)

export const studentDocument = pgTable('student_document', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  studentId: uuid('student_id').notNull(),
  kind: text('kind').notNull(),
  label: text('label').notNull(),
  pathname: text('pathname').notNull(),
  contentType: text('content_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  uploadedBy: text('uploaded_by'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', tz),
})

export const enrollment = pgTable('enrollment', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  studentId: uuid('student_id').notNull(),
  academicYearId: uuid('academic_year_id').notNull(),
  classId: uuid('class_id'),
  grade: text('grade').notNull(),
  status: text('status').notNull().default('ACTIVE'),
  enrolledOn: date('enrolled_on').notNull().defaultNow(),
  statusChangedOn: date('status_changed_on'),
  statusNote: text('status_note'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
})

const score = (name: string) => numeric(name, { precision: 5, scale: 2, mode: 'number' })

export const assessment = pgTable('assessment', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  classSubjectId: uuid('class_subject_id').notNull(),
  classId: uuid('class_id').notNull(),
  subjectId: uuid('subject_id').notNull(),
  teacherId: uuid('teacher_id'),
  kind: text('kind').notNull(),
  title: text('title').notNull(),
  term: integer('term').notNull().default(1),
  heldOn: date('held_on').notNull(),
  weight: score('weight').notNull().default(1),
  maxScore: score('max_score').notNull().default(10),
  notes: text('notes'),
  createdBy: text('created_by'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', tz),
})

export const assessmentScore = pgTable('assessment_score', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  assessmentId: uuid('assessment_id').notNull(),
  studentId: uuid('student_id').notNull(),
  enrollmentId: uuid('enrollment_id').notNull(),
  score: score('score'),
  note: text('note'),
  updatedBy: text('updated_by'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
})

export const scoreChange = pgTable('score_change', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  scoreId: uuid('score_id').notNull(),
  oldScore: score('old_score'),
  newScore: score('new_score'),
  reason: text('reason').notNull(),
  changedBy: text('changed_by').notNull(),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
})

export const attendanceSession = pgTable('attendance_session', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  classSubjectId: uuid('class_subject_id').notNull(),
  classId: uuid('class_id').notNull(),
  subjectId: uuid('subject_id').notNull(),
  teacherId: uuid('teacher_id'),
  heldOn: date('held_on').notNull(),
  lessons: integer('lessons').notNull().default(1),
  term: integer('term').notNull().default(1),
  content: text('content'),
  createdBy: text('created_by'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
})

export const attendanceRecord = pgTable('attendance_record', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  sessionId: uuid('session_id').notNull(),
  studentId: uuid('student_id').notNull(),
  enrollmentId: uuid('enrollment_id').notNull(),
  status: text('status').notNull(),
  updatedBy: text('updated_by'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
})

export const attendanceChange = pgTable('attendance_change', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  recordId: uuid('record_id').notNull(),
  oldStatus: text('old_status').notNull(),
  newStatus: text('new_status').notNull(),
  reason: text('reason').notNull(),
  changedBy: text('changed_by').notNull(),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
})

/* ---------- Biblioteca ---------- */

export const book = pgTable('book', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  title: text('title').notNull(),
  authors: text('authors').notNull(),
  isbn: text('isbn'),
  publisher: text('publisher'),
  category: text('category'),
  publishedYear: integer('published_year'),
  notes: text('notes'),
  createdBy: text('created_by'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', tz),
})

export const bookCopy = pgTable('book_copy', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  bookId: uuid('book_id').notNull(),
  code: text('code').notNull(),
  condition: text('condition').notNull().default('GOOD'),
  status: text('status').notNull().default('AVAILABLE'),
  notes: text('notes'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', tz),
})

export const bookLoan = pgTable('book_loan', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  copyId: uuid('copy_id').notNull(),
  bookId: uuid('book_id').notNull(),
  borrowerType: text('borrower_type').notNull(),
  studentId: uuid('student_id'),
  teacherId: uuid('teacher_id'),
  loanedOn: date('loaned_on').notNull(),
  dueOn: date('due_on').notNull(),
  returnedOn: date('returned_on'),
  status: text('status').notNull().default('ACTIVE'),
  renewals: integer('renewals').notNull().default(0),
  lateDays: integer('late_days').notNull().default(0),
  fineAmount: numeric('fine_amount', { precision: 10, scale: 2, mode: 'number' }).notNull().default(0),
  fineStatus: text('fine_status').notNull().default('NONE'),
  returnCondition: text('return_condition'),
  notes: text('notes'),
  dueAlertSentAt: timestamp('due_alert_sent_at', tz),
  overdueAlertSentAt: timestamp('overdue_alert_sent_at', tz),
  createdBy: text('created_by'),
  closedBy: text('closed_by'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
})

export const bookLoanEvent = pgTable('book_loan_event', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  loanId: uuid('loan_id').notNull(),
  kind: text('kind').notNull(),
  oldDueOn: date('old_due_on'),
  newDueOn: date('new_due_on'),
  reason: text('reason'),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
  actorUserId: text('actor_user_id'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
})

export const auditLog = pgTable('audit_log', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id'),
  actorUserId: text('actor_user_id'),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id'),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
})

export const occurrenceType = pgTable('occurrence_type', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  name: text('name').notNull(),
  isPositive: boolean('is_positive').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', tz),
})

export const occurrence = pgTable('occurrence', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  studentId: uuid('student_id').notNull(),
  classId: uuid('class_id'),
  enrollmentId: uuid('enrollment_id'),
  academicYearId: uuid('academic_year_id'),
  typeId: uuid('type_id').notNull(),
  recordedByUserId: text('recorded_by_user_id').notNull(),
  teacherId: uuid('teacher_id'),
  occurredOn: date('occurred_on').notNull(),
  occurredAt: timestamp('occurred_at', tz).notNull(),
  term: integer('term').notNull().default(1),
  severity: text('severity').notNull(),
  description: text('description').notNull(),
  measures: jsonb('measures').$type<string[]>().notNull().default([]),
  measuresNote: text('measures_note'),
  status: text('status').notNull().default('PENDING'),
  visibleToFamily: boolean('visible_to_family').notNull().default(true),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', tz),
})

export const occurrenceChange = pgTable('occurrence_change', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  occurrenceId: uuid('occurrence_id').notNull(),
  action: text('action').notNull(),
  reason: text('reason').notNull(),
  changedBy: text('changed_by').notNull(),
  oldValues: jsonb('old_values').$type<Record<string, unknown>>().notNull().default({}),
  newValues: jsonb('new_values').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
})

export const occurrenceAlertSent = pgTable(
  'occurrence_alert_sent',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    schoolId: uuid('school_id').notNull(),
    studentId: uuid('student_id').notNull(),
    academicYearId: uuid('academic_year_id').notNull(),
    term: integer('term').notNull(),
    kind: text('kind').notNull().default('CRITICAL_COUNT'),
    countAtSend: integer('count_at_send').notNull(),
    createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('occurrence_alert_sent_uniq').on(t.schoolId, t.studentId, t.academicYearId, t.term, t.kind)],
)

export const notification = pgTable('notification', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull(),
  schoolId: uuid('school_id'),
  title: text('title').notNull(),
  body: text('body'),
  href: text('href'),
  readAt: timestamp('read_at', tz),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
})

export const schoolEnrollment = pgTable('school_enrollments', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  studentId: uuid('student_id').notNull(),
  academicYearId: uuid('academic_year_id').notNull(),
  classId: uuid('class_id'),
  status: text('status').notNull().default('pending'),
  enrollmentType: text('enrollment_type').notNull().default('new'),
  contractAccepted: boolean('contract_accepted').notNull().default(false),
  contractAcceptedAt: timestamp('contract_accepted_at', tz),
  financialCleared: boolean('financial_cleared').notNull().default(false),
  documentsCleared: boolean('documents_cleared').notNull().default(false),
  notes: text('notes'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
})

export const academicHistory = pgTable('academic_history', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  studentId: uuid('student_id').notNull(),
  academicYearId: uuid('academic_year_id').notNull(),
  gradeLevel: text('grade_level').notNull(),
  result: text('result').notNull(),
  finalAverage: numeric('final_average', { precision: 5, scale: 2, mode: 'number' }),
  attendanceRate: numeric('attendance_rate', { precision: 5, scale: 2, mode: 'number' }),
  institutionName: text('institution_name'),
  notes: text('notes'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
})

export const studentAttendance = pgTable('student_attendance', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id')
    .notNull()
    .references(() => school.id, { onDelete: 'cascade' }),
  studentId: uuid('student_id')
    .notNull()
    .references(() => student.id, { onDelete: 'cascade' }),
  classId: uuid('class_id').references(() => schoolClass.id, { onDelete: 'set null' }),
  date: date('date').notNull(),
  status: text('status').notNull().default('present'), // 'present' | 'absent' | 'justified' | 'late'
  notes: text('notes'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
})



export const studentAchievement = pgTable(
  'student_achievement',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    schoolId: uuid('school_id').notNull(),
    studentId: uuid('student_id').notNull(),
    passportId: uuid('passport_id').notNull(),
    category: text('category').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    achievedOn: date('achieved_on').notNull(),
    evidencePathname: text('evidence_pathname'),
    evidenceContentType: text('evidence_content_type'),
    evidenceSizeBytes: integer('evidence_size_bytes'),
    recordedByUserId: text('recorded_by_user_id').notNull(),
    createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  },
  (t) => [
    index('idx_student_achievement_student_date').on(t.schoolId, t.studentId, t.achievedOn.desc(), t.createdAt.desc()),
    index('idx_student_achievement_passport_date').on(t.passportId, t.achievedOn.desc(), t.createdAt.desc()),
  ],
)

/* ---------- Comunicação e mural de avisos (PR #9) ---------- */

export const schoolAnnouncement = pgTable('school_announcement', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  classId: uuid('class_id'),
  authorId: text('author_id').notNull(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  priority: text('priority').notNull().default('NORMAL'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', tz),
})

export const announcementRead = pgTable(
  'announcement_read',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    schoolId: uuid('school_id').notNull(),
    announcementId: uuid('announcement_id').notNull(),
    userId: text('user_id').notNull(),
    readAt: timestamp('read_at', tz).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('announcement_read_uniq').on(t.announcementId, t.userId)],
)

/* ---------- Portaria e controle de acesso (PR #12) ---------- */

export const ACCESS_METHODS = { NFC: 'NFC', FACIAL: 'FACIAL', MANUAL: 'MANUAL' } as const
export type AccessMethod = keyof typeof ACCESS_METHODS

export const ACCESS_TYPES = { ENTRY: 'ENTRADA', EXIT: 'SAIDA' } as const
export type AccessType = keyof typeof ACCESS_TYPES

export const accessDevice = pgTable('access_device', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  name: text('name').notNull(),
  deviceKeyHash: text('device_key_hash').notNull().unique(),
  location: text('location'),
  isActive: boolean('is_active').notNull().default(true),
  lastSeenAt: timestamp('last_seen_at', tz),
  createdBy: text('created_by'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', tz),
})

export const studentCredential = pgTable(
  'student_credential',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    schoolId: uuid('school_id').notNull(),
    studentId: uuid('student_id').notNull().unique(),
    nfcCardUid: text('nfc_card_uid'),
    facialProfileId: text('facial_profile_id'),
    isActive: boolean('is_active').notNull().default(true),
    consentAt: timestamp('consent_at', tz),
    updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('student_credential_nfc_uniq').on(t.nfcCardUid),
    uniqueIndex('student_credential_facial_uniq').on(t.facialProfileId),
  ],
)

export const studentAccessLog = pgTable(
  'student_access_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    schoolId: uuid('school_id').notNull(),
    studentId: uuid('student_id').notNull(),
    deviceId: uuid('device_id'),
    method: text('method').notNull(),
    type: text('type').notNull(),
    occurredAt: timestamp('occurred_at', tz).notNull().defaultNow(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  },
  (t) => [
    index('student_access_log_school_time').on(t.schoolId, t.occurredAt),
    index('student_access_log_student_time').on(t.studentId, t.occurredAt),
  ],
)

/* ---------- Passaporte Educacional · Validação por QR (PR #14) ---------- */

export const passportVerification = pgTable(
  'passport_verification',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    schoolId: uuid('school_id').notNull(),
    studentId: uuid('student_id').notNull(),
    verifierUserId: text('verifier_user_id').notNull(),
    status: text('status').notNull(), // 'VALID' | 'REVOKED'
    occurredAt: timestamp('occurred_at', tz).notNull().defaultNow(),
  },
  (t) => [index('passport_verification_school_time').on(t.schoolId, t.occurredAt)],
)

/* ---------- Agenda escolar: eventos, provas e trabalhos (PR #11) ---------- */

export const schoolEvent = pgTable('school_event', {
  id: uuid('id').primaryKey().defaultRandom(),
  schoolId: uuid('school_id').notNull(),
  classId: uuid('class_id'),
  subjectId: uuid('subject_id'),
  kind: text('kind').notNull().default('EVENT'), // EVENT | EXAM | ASSIGNMENT
  title: text('title').notNull(),
  description: text('description'),
  startsAt: timestamp('starts_at', tz).notNull(),
  location: text('location'),
  createdBy: text('created_by'),
  createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tz).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', tz),
})

/* ---------- Documentos e Declarações Escolares (PR #15) ---------- */

export const DOCUMENT_TYPES = {
  ENROLLMENT_DECLARATION: 'Declaração de matrícula',
  ATTENDANCE_PROOF: 'Comprovante de frequência',
  PARTIAL_TRANSCRIPT: 'Histórico parcial',
} as const
export type DocumentType = keyof typeof DOCUMENT_TYPES

export const issuedDocument = pgTable(
  'issued_document',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    schoolId: uuid('school_id').notNull(),
    studentId: uuid('student_id').notNull(),
    docType: text('doc_type').notNull(),
    verificationCode: text('verification_code').notNull().unique(),
    /** Snapshot dos dados no momento da emissão (não muda se os dados mudarem depois). */
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    issuedBy: text('issued_by'),
    revokedAt: timestamp('revoked_at', tz),
    createdAt: timestamp('created_at', tz).notNull().defaultNow(),
  },
  (t) => [
    index('issued_document_school_time').on(t.schoolId, t.createdAt),
    index('issued_document_student').on(t.studentId),
  ],
)
