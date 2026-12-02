import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// 1. Users (Auth & RBAC)
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  fullName: text('full_name').notNull(),
  passwordHash: text('password_hash'),
  role: text('role').notNull().default('STUDENT'), // 'ADMIN' | 'TEACHER' | 'STUDENT'
  isActive: boolean('is_active').notNull().default(true),
  resetTokenHash: text('reset_token_hash'),
  resetTokenExpiresAt: timestamp('reset_token_expires_at'),
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 2. Departments
export const departments = pgTable('departments', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  hodName: text('hod_name'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 3. Academic Programs
export const academicPrograms = pgTable('academic_programs', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  departmentId: integer('department_id')
    .references(() => departments.id, { onDelete: 'cascade' })
    .notNull(),
  durationYears: integer('duration_years').notNull().default(4),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 4. Semesters
export const semesters = pgTable('semesters', {
  id: serial('id').primaryKey(),
  number: integer('number').notNull(),
  name: text('name').notNull(),
  academicYear: text('academic_year').notNull(),
  isActive: boolean('is_active').notNull().default(true),
});

// 5. Sections
export const sections = pgTable('sections', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  programId: integer('program_id')
    .references(() => academicPrograms.id, { onDelete: 'cascade' })
    .notNull(),
  semesterId: integer('semester_id')
    .references(() => semesters.id, { onDelete: 'cascade' })
    .notNull(),
});

// 5b. Schools / Departments Master
export const schools = pgTable('schools', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull().unique(),
  departmentId: integer('department_id').references(() => departments.id),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 5c. Degrees / Programme Types Master
export const degrees = pgTable('degrees', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull().unique(),
  maxSemesters: integer('max_semesters').notNull().default(8),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 5d. Branches / Courses Master (School + Degree -> Course with configurable duration)
export const courses = pgTable(
  'courses',
  {
    id: serial('id').primaryKey(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    schoolId: integer('school_id')
      .references(() => schools.id, { onDelete: 'cascade' })
      .notNull(),
    degreeId: integer('degree_id')
      .references(() => degrees.id, { onDelete: 'cascade' })
      .notNull(),
    maxSemesters: integer('max_semesters').notNull().default(8),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('courses_school_degree_name_uniq').on(
      table.schoolId,
      table.degreeId,
      table.name
    ),
  ]
);

// 6. Students
export const students = pgTable('students', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  registrationNo: text('registration_no').notNull().unique(),
  rollNumber: text('roll_number').notNull(),
  departmentId: integer('department_id')
    .references(() => departments.id)
    .notNull(),
  programId: integer('program_id')
    .references(() => academicPrograms.id)
    .notNull(),
  schoolId: integer('school_id').references(() => schools.id),
  degreeId: integer('degree_id').references(() => degrees.id),
  courseId: integer('course_id').references(() => courses.id),
  semesterId: integer('semester_id')
    .references(() => semesters.id)
    .notNull(),
  sectionId: integer('section_id')
    .references(() => sections.id)
    .notNull(),
  phone: text('phone'),
  batchYear: integer('batch_year').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 7. Teachers
export const teachers = pgTable('teachers', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  employeeId: text('employee_id').notNull().unique(),
  designation: text('designation').notNull(),
  departmentId: integer('department_id')
    .references(() => departments.id)
    .notNull(),
  phone: text('phone'),
  officeRoom: text('office_room'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 8. Subjects
export const subjects = pgTable('subjects', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  credits: integer('credits').notNull().default(4),
  departmentId: integer('department_id')
    .references(() => departments.id)
    .notNull(),
  semesterId: integer('semester_id')
    .references(() => semesters.id)
    .notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 9. Classrooms (with Geofencing Coordinates)
export const classrooms = pgTable('classrooms', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  building: text('building').notNull(),
  floor: text('floor').notNull(),
  latitude: doublePrecision('latitude').notNull(),
  longitude: doublePrecision('longitude').notNull(),
  radiusMeters: integer('radius_meters').notNull().default(60),
  capacity: integer('capacity').notNull().default(70),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 10. TeacherSubjects (Faculty-Course-Section assignment)
export const teacherSubjects = pgTable(
  'teacher_subjects',
  {
    id: serial('id').primaryKey(),
    teacherId: integer('teacher_id')
      .references(() => teachers.id, { onDelete: 'cascade' })
      .notNull(),
    subjectId: integer('subject_id')
      .references(() => subjects.id, { onDelete: 'cascade' })
      .notNull(),
    sectionId: integer('section_id')
      .references(() => sections.id, { onDelete: 'cascade' })
      .notNull(),
    defaultClassroomId: integer('default_classroom_id').references(
      () => classrooms.id
    ),
    scheduleSlot: text('schedule_slot'),
  },
  (table) => [
    uniqueIndex('teacher_subject_section_uniq').on(
      table.teacherId,
      table.subjectId,
      table.sectionId
    ),
  ]
);

// 11. StudentEnrollments
export const studentEnrollments = pgTable(
  'student_enrollments',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull(),
    subjectId: integer('subject_id')
      .references(() => subjects.id, { onDelete: 'cascade' })
      .notNull(),
    sectionId: integer('section_id')
      .references(() => sections.id, { onDelete: 'cascade' })
      .notNull(),
    enrolledAt: timestamp('enrolled_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('student_subject_enrollment_uniq').on(
      table.studentId,
      table.subjectId
    ),
  ]
);

// 12. AttendanceSessions
export const attendanceSessions = pgTable(
  'attendance_sessions',
  {
    id: serial('id').primaryKey(),
    sessionCode: text('session_code').notNull().unique(),
    teacherId: integer('teacher_id')
      .references(() => teachers.id, { onDelete: 'cascade' })
      .notNull(),
    subjectId: integer('subject_id')
      .references(() => subjects.id)
      .notNull(),
    sectionId: integer('section_id')
      .references(() => sections.id)
      .notNull(),
    classroomId: integer('classroom_id')
      .references(() => classrooms.id)
      .notNull(),
    status: text('status').notNull().default('ACTIVE'), // 'ACTIVE' | 'CLOSED' | 'EXPIRED'
    durationMinutes: integer('duration_minutes').notNull().default(10),
    qrRotationSeconds: integer('qr_rotation_seconds').notNull().default(20),
    geofenceRadiusMeters: integer('geofence_radius_meters'),
    startedAt: timestamp('started_at').defaultNow().notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    closedAt: timestamp('closed_at'),
  },
  (table) => [index('attendance_sessions_status_idx').on(table.status)]
);

// 13. QRTokens (Cryptographically Secure Short-Lived Tokens)
export const qrTokens = pgTable(
  'qr_tokens',
  {
    id: serial('id').primaryKey(),
    sessionId: integer('session_id')
      .references(() => attendanceSessions.id, { onDelete: 'cascade' })
      .notNull(),
    token: text('token').notNull().unique(),
    nonce: text('nonce').notNull(),
    issuedAt: timestamp('issued_at').defaultNow().notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    isRevoked: boolean('is_revoked').notNull().default(false),
  },
  (table) => [index('qr_tokens_session_idx').on(table.sessionId)]
);

// 14. QRTokenClaims (One-Time Token Claims & Multi-Factor Verification Pipeline State)
export const qrTokenClaims = pgTable(
  'qr_token_claims',
  {
    id: serial('id').primaryKey(),
    qrTokenId: integer('qr_token_id')
      .references(() => qrTokens.id, { onDelete: 'cascade' })
      .notNull(),
    sessionId: integer('session_id')
      .references(() => attendanceSessions.id, { onDelete: 'cascade' })
      .notNull(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull(),
    claimNonce: text('claim_nonce').notNull().unique(),
    livenessChallenge: text('liveness_challenge').notNull(),
    qrVerified: boolean('qr_verified').notNull().default(true),
    faceVerified: boolean('face_verified').notNull().default(false),
    faceSimilarity: doublePrecision('face_similarity'),
    livenessVerified: boolean('liveness_verified').notNull().default(false),
    livenessDetails: text('liveness_details'),
    geoVerified: boolean('geo_verified').notNull().default(false),
    distanceMeters: doublePrecision('distance_meters'),
    submittedLat: doublePrecision('submitted_lat'),
    submittedLng: doublePrecision('submitted_lng'),
    consumed: boolean('consumed').notNull().default(false),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('qr_token_student_claim_uniq').on(
      table.qrTokenId,
      table.studentId
    ),
  ]
);

// 15. FaceEnrollments (Privacy-Preserving Biometric Vectors Only - No Raw Images)
export const faceEnrollments = pgTable('face_enrollments', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id')
    .references(() => students.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  descriptorJson: text('descriptor_json').notNull(),
  templateHash: text('template_hash').notNull(),
  consentGiven: boolean('consent_given').notNull().default(false),
  consentTimestamp: timestamp('consent_timestamp').notNull(),
  retentionDays: integer('retention_days').notNull().default(365),
  enrolledAt: timestamp('enrolled_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 16. AttendanceRecords (Duplicate Prevention Enforced at DB Level)
export const attendanceRecords = pgTable(
  'attendance_records',
  {
    id: serial('id').primaryKey(),
    sessionId: integer('session_id')
      .references(() => attendanceSessions.id, { onDelete: 'cascade' })
      .notNull(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull(),
    status: text('status').notNull().default('PRESENT'), // 'PRESENT' | 'MANUAL_PRESENT' | 'EXCUSED' | 'ABSENT'
    verificationMethod: text('verification_method')
      .notNull()
      .default('MULTI_FACTOR'),
    faceScore: doublePrecision('face_score'),
    livenessPassed: boolean('liveness_passed').notNull().default(false),
    distanceMeters: doublePrecision('distance_meters'),
    overrideReason: text('override_reason'),
    reviewedByUserId: integer('reviewed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    markedAt: timestamp('marked_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('attendance_session_student_uniq').on(
      table.sessionId,
      table.studentId
    ),
  ]
);

// 17. VerificationLogs (Security & Rejection Telemetry)
export const verificationLogs = pgTable(
  'verification_logs',
  {
    id: serial('id').primaryKey(),
    sessionId: integer('session_id').references(() => attendanceSessions.id, {
      onDelete: 'set null',
    }),
    studentId: integer('student_id').references(() => students.id, {
      onDelete: 'set null',
    }),
    userId: integer('user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    stage: text('stage').notNull(), // 'QR' | 'FACE' | 'LIVENESS' | 'GEOFENCE' | 'FINAL_COMMIT'
    outcome: text('outcome').notNull(), // 'PASS' | 'REJECTED'
    reasonCode: text('reason_code').notNull(),
    details: text('details'),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('verification_logs_outcome_idx').on(table.outcome),
    index('verification_logs_created_idx').on(table.createdAt),
  ]
);

// 18. AuditLogs
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorUserId: integer('actor_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    actorEmail: text('actor_email'),
    actorRole: text('actor_role'),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    metadata: text('metadata'),
    ipAddress: text('ip_address'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('audit_logs_created_idx').on(table.createdAt)]
);

// 19. SystemSettings (e.g., Institution Config, Custom Logo DataURL, Default Thresholds)
export const systemSettings = pgTable('system_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Drizzle Relations
export const usersRelations = relations(users, ({ one }) => ({
  student: one(students, {
    fields: [users.id],
    references: [students.userId],
  }),
  teacher: one(teachers, {
    fields: [users.id],
    references: [teachers.userId],
  }),
}));

export const departmentsRelations = relations(departments, ({ many }) => ({
  programs: many(academicPrograms),
  students: many(students),
  teachers: many(teachers),
  subjects: many(subjects),
}));

export const schoolsRelations = relations(schools, ({ many, one }) => ({
  department: one(departments, {
    fields: [schools.departmentId],
    references: [departments.id],
  }),
  courses: many(courses),
  students: many(students),
}));

export const degreesRelations = relations(degrees, ({ many }) => ({
  courses: many(courses),
  students: many(students),
}));

export const coursesRelations = relations(courses, ({ one, many }) => ({
  school: one(schools, {
    fields: [courses.schoolId],
    references: [schools.id],
  }),
  degree: one(degrees, {
    fields: [courses.degreeId],
    references: [degrees.id],
  }),
  students: many(students),
}));

export const studentsRelations = relations(students, ({ one, many }) => ({
  user: one(users, {
    fields: [students.userId],
    references: [users.id],
  }),
  department: one(departments, {
    fields: [students.departmentId],
    references: [departments.id],
  }),
  program: one(academicPrograms, {
    fields: [students.programId],
    references: [academicPrograms.id],
  }),
  school: one(schools, {
    fields: [students.schoolId],
    references: [schools.id],
  }),
  degree: one(degrees, {
    fields: [students.degreeId],
    references: [degrees.id],
  }),
  course: one(courses, {
    fields: [students.courseId],
    references: [courses.id],
  }),
  semester: one(semesters, {
    fields: [students.semesterId],
    references: [semesters.id],
  }),
  section: one(sections, {
    fields: [students.sectionId],
    references: [sections.id],
  }),
  faceEnrollment: one(faceEnrollments, {
    fields: [students.id],
    references: [faceEnrollments.studentId],
  }),
  enrollments: many(studentEnrollments),
  attendanceRecords: many(attendanceRecords),
}));

export const teachersRelations = relations(teachers, ({ one, many }) => ({
  user: one(users, {
    fields: [teachers.userId],
    references: [users.id],
  }),
  department: one(departments, {
    fields: [teachers.departmentId],
    references: [departments.id],
  }),
  assignments: many(teacherSubjects),
  sessions: many(attendanceSessions),
}));

export const attendanceSessionsRelations = relations(
  attendanceSessions,
  ({ one, many }) => ({
    teacher: one(teachers, {
      fields: [attendanceSessions.teacherId],
      references: [teachers.id],
    }),
    subject: one(subjects, {
      fields: [attendanceSessions.subjectId],
      references: [subjects.id],
    }),
    section: one(sections, {
      fields: [attendanceSessions.sectionId],
      references: [sections.id],
    }),
    classroom: one(classrooms, {
      fields: [attendanceSessions.classroomId],
      references: [classrooms.id],
    }),
    qrTokens: many(qrTokens),
    records: many(attendanceRecords),
  })
);
