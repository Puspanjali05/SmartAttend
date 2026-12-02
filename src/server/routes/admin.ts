import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { and, count, desc, eq, ilike, or } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  academicPrograms,
  attendanceRecords,
  attendanceSessions,
  auditLogs,
  classrooms,
  departments,
  faceEnrollments,
  sections,
  semesters,
  studentEnrollments,
  students,
  subjects,
  systemSettings,
  teachers,
  teacherSubjects,
  users,
  verificationLogs,
} from '../../db/schema.ts';
import {
  AuthRequest,
  getClientIp,
  recordAuditLog,
  requireAuth,
  requireRole,
} from '../middleware/auth.ts';
import { generateSecureToken } from '../security.ts';

const router = Router();
router.use(requireAuth, requireRole('ADMIN'));

// GET /api/admin/dashboard
router.get('/dashboard', async (_req, res) => {
  try {
    const [
      [{ totalStudents }],
      [{ totalTeachers }],
      [{ totalDepartments }],
      [{ totalSubjects }],
      [{ activeSessions }],
      allRecords,
      recentSessions,
      suspiciousAttempts,
      recentAudits,
      allDepts,
    ] = await Promise.all([
      db.select({ totalStudents: count() }).from(students),
      db.select({ totalTeachers: count() }).from(teachers),
      db.select({ totalDepartments: count() }).from(departments),
      db.select({ totalSubjects: count() }).from(subjects),
      db
        .select({ activeSessions: count() })
        .from(attendanceSessions)
        .where(eq(attendanceSessions.status, 'ACTIVE')),
      db.select().from(attendanceRecords),
      db
        .select({
          id: attendanceSessions.id,
          sessionCode: attendanceSessions.sessionCode,
          status: attendanceSessions.status,
          startedAt: attendanceSessions.startedAt,
          subjectCode: subjects.code,
          subjectName: subjects.name,
          teacherName: users.fullName,
          classroomCode: classrooms.code,
        })
        .from(attendanceSessions)
        .innerJoin(subjects, eq(attendanceSessions.subjectId, subjects.id))
        .innerJoin(teachers, eq(attendanceSessions.teacherId, teachers.id))
        .innerJoin(users, eq(teachers.userId, users.id))
        .innerJoin(classrooms, eq(attendanceSessions.classroomId, classrooms.id))
        .orderBy(desc(attendanceSessions.startedAt))
        .limit(8),
      db
        .select({
          id: verificationLogs.id,
          stage: verificationLogs.stage,
          outcome: verificationLogs.outcome,
          reasonCode: verificationLogs.reasonCode,
          details: verificationLogs.details,
          ipAddress: verificationLogs.ipAddress,
          createdAt: verificationLogs.createdAt,
          studentName: users.fullName,
        })
        .from(verificationLogs)
        .leftJoin(users, eq(verificationLogs.userId, users.id))
        .where(eq(verificationLogs.outcome, 'REJECTED'))
        .orderBy(desc(verificationLogs.createdAt))
        .limit(10),
      db
        .select()
        .from(auditLogs)
        .orderBy(desc(auditLogs.createdAt))
        .limit(8),
      db.select().from(departments),
    ]);

    const presentRecords = allRecords.filter(
      (r) => r.status === 'PRESENT' || r.status === 'MANUAL_PRESENT'
    ).length;
    const overallAttendancePct =
      allRecords.length > 0
        ? Number(((presentRecords / allRecords.length) * 100).toFixed(1))
        : 0;

    // Build trend by date from sessions + records
    const sessionRows = await db
      .select({
        id: attendanceSessions.id,
        startedAt: attendanceSessions.startedAt,
      })
      .from(attendanceSessions)
      .orderBy(attendanceSessions.startedAt);

    const trendMap = new Map<string, { present: number; absent: number }>();
    const sessionDateById = new Map<number, string>();
    for (const s of sessionRows) {
      const dKey = new Date(s.startedAt).toISOString().slice(0, 10);
      sessionDateById.set(s.id, dKey);
      if (!trendMap.has(dKey)) trendMap.set(dKey, { present: 0, absent: 0 });
    }
    for (const rec of allRecords) {
      const dKey = sessionDateById.get(rec.sessionId);
      if (!dKey) continue;
      const bucket = trendMap.get(dKey)!;
      if (rec.status === 'PRESENT' || rec.status === 'MANUAL_PRESENT') {
        bucket.present += 1;
      } else {
        bucket.absent += 1;
      }
    }

    const attendanceTrend = Array.from(trendMap.entries()).map(([date, v]) => {
      const tot = v.present + v.absent;
      return {
        date,
        present: v.present,
        absent: v.absent,
        rate: tot > 0 ? Math.round((v.present / tot) * 100) : 0,
      };
    });

    // Rejected breakdown by reasonCode
    const allRejected = await db
      .select({ reasonCode: verificationLogs.reasonCode })
      .from(verificationLogs)
      .where(eq(verificationLogs.outcome, 'REJECTED'));

    const rejectionCounts = new Map<string, number>();
    for (const row of allRejected) {
      rejectionCounts.set(
        row.reasonCode,
        (rejectionCounts.get(row.reasonCode) || 0) + 1
      );
    }

    return res.json({
      kpis: {
        totalStudents: Number(totalStudents),
        totalTeachers: Number(totalTeachers),
        totalDepartments: Number(totalDepartments),
        totalSubjects: Number(totalSubjects),
        activeSessions: Number(activeSessions),
        overallAttendancePct,
        suspiciousCount: allRejected.length,
      },
      attendanceTrend,
      rejectionBreakdown: Array.from(rejectionCounts.entries()).map(
        ([reason, total]) => ({ reason, total })
      ),
      recentSessions,
      suspiciousAttempts,
      recentAudits,
      departments: allDepts,
    });
  } catch (error) {
    console.error('Admin dashboard error:', error);
    return res.status(500).json({ error: 'Failed to load admin dashboard.' });
  }
});

// STUDENTS CRUD
router.get('/students', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const deptId = req.query.departmentId ? Number(req.query.departmentId) : null;

    const rows = await db
      .select({
        id: students.id,
        userId: users.id,
        fullName: users.fullName,
        email: users.email,
        isActive: users.isActive,
        registrationNo: students.registrationNo,
        rollNumber: students.rollNumber,
        departmentId: students.departmentId,
        departmentCode: departments.code,
        programId: students.programId,
        programCode: academicPrograms.code,
        semesterId: students.semesterId,
        semesterNumber: semesters.number,
        sectionId: students.sectionId,
        sectionName: sections.name,
        phone: students.phone,
        batchYear: students.batchYear,
        faceEnrolled: faceEnrollments.id,
      })
      .from(students)
      .innerJoin(users, eq(students.userId, users.id))
      .innerJoin(departments, eq(students.departmentId, departments.id))
      .innerJoin(academicPrograms, eq(students.programId, academicPrograms.id))
      .innerJoin(semesters, eq(students.semesterId, semesters.id))
      .innerJoin(sections, eq(students.sectionId, sections.id))
      .leftJoin(faceEnrollments, eq(students.id, faceEnrollments.studentId))
      .where(
        and(
          deptId ? eq(students.departmentId, deptId) : undefined,
          q
            ? or(
                ilike(users.fullName, `%${q}%`),
                ilike(users.email, `%${q}%`),
                ilike(students.registrationNo, `%${q}%`),
                ilike(students.rollNumber, `%${q}%`)
              )
            : undefined
        )
      )
      .orderBy(students.registrationNo);

    return res.json({
      students: rows.map((r) => ({ ...r, faceEnrolled: Boolean(r.faceEnrolled) })),
    });
  } catch (error) {
    console.error('List students error:', error);
    return res.status(500).json({ error: 'Failed to load students.' });
  }
});

router.post('/students', async (req: AuthRequest, res) => {
  try {
    const {
      fullName,
      email,
      password,
      registrationNo,
      rollNumber,
      departmentId,
      programId,
      semesterId,
      sectionId,
      phone,
      batchYear,
    } = req.body;

    if (!fullName || !email || !registrationNo || !rollNumber) {
      return res.status(400).json({ error: 'Missing required student fields.' });
    }

    const hash = await bcrypt.hash(password || 'Outr@2026', 10);
    const [createdUser] = await db
      .insert(users)
      .values({
        uid: `cred_${generateSecureToken(12)}`,
        email: String(email).trim().toLowerCase(),
        fullName: String(fullName).trim(),
        passwordHash: hash,
        role: 'STUDENT',
        isActive: true,
      })
      .returning();

    const [createdStudent] = await db
      .insert(students)
      .values({
        userId: createdUser.id,
        registrationNo: String(registrationNo).trim(),
        rollNumber: String(rollNumber).trim().toUpperCase(),
        departmentId: Number(departmentId),
        programId: Number(programId),
        semesterId: Number(semesterId),
        sectionId: Number(sectionId),
        phone: phone ? String(phone).trim() : null,
        batchYear: Number(batchYear) || 2023,
      })
      .returning();

    // Auto-enroll in department semester subjects
    const subs = await db
      .select()
      .from(subjects)
      .where(
        and(
          eq(subjects.departmentId, Number(departmentId)),
          eq(subjects.semesterId, Number(semesterId))
        )
      );
    for (const s of subs) {
      await db
        .insert(studentEnrollments)
        .values({
          studentId: createdStudent.id,
          subjectId: s.id,
          sectionId: Number(sectionId),
        })
        .onConflictDoNothing();
    }

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'STUDENT_CREATED',
      entityType: 'STUDENT',
      entityId: createdStudent.id,
      metadata: { registrationNo },
      ipAddress: getClientIp(req),
    });

    return res.status(201).json({ student: createdStudent });
  } catch (error) {
    console.error('Create student error:', error);
    return res.status(500).json({ error: 'Failed to create student record.' });
  }
});

router.patch('/students/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const {
      fullName,
      rollNumber,
      departmentId,
      programId,
      semesterId,
      sectionId,
      phone,
      isActive,
    } = req.body;

    const [existing] = await db
      .select()
      .from(students)
      .where(eq(students.id, id))
      .limit(1);
    if (!existing) return res.status(404).json({ error: 'Student not found.' });

    if (fullName !== undefined || isActive !== undefined) {
      await db
        .update(users)
        .set({
          ...(fullName !== undefined ? { fullName: String(fullName).trim() } : {}),
          ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing.userId));
    }

    const [updated] = await db
      .update(students)
      .set({
        ...(rollNumber !== undefined ? { rollNumber: String(rollNumber).trim() } : {}),
        ...(departmentId !== undefined ? { departmentId: Number(departmentId) } : {}),
        ...(programId !== undefined ? { programId: Number(programId) } : {}),
        ...(semesterId !== undefined ? { semesterId: Number(semesterId) } : {}),
        ...(sectionId !== undefined ? { sectionId: Number(sectionId) } : {}),
        ...(phone !== undefined ? { phone: String(phone).trim() } : {}),
      })
      .where(eq(students.id, id))
      .returning();

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'STUDENT_UPDATED',
      entityType: 'STUDENT',
      entityId: id,
      ipAddress: getClientIp(req),
    });

    return res.json({ student: updated });
  } catch (error) {
    console.error('Update student error:', error);
    return res.status(500).json({ error: 'Failed to update student.' });
  }
});

router.delete('/students/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [existing] = await db
      .select()
      .from(students)
      .where(eq(students.id, id))
      .limit(1);
    if (!existing) return res.status(404).json({ error: 'Student not found.' });

    await db.delete(users).where(eq(users.id, existing.userId));

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'STUDENT_DELETED',
      entityType: 'STUDENT',
      entityId: id,
      ipAddress: getClientIp(req),
    });

    return res.json({ deleted: true });
  } catch (error) {
    console.error('Delete student error:', error);
    return res.status(500).json({ error: 'Failed to delete student.' });
  }
});

// TEACHERS CRUD
router.get('/teachers', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: teachers.id,
        userId: users.id,
        fullName: users.fullName,
        email: users.email,
        isActive: users.isActive,
        employeeId: teachers.employeeId,
        designation: teachers.designation,
        departmentId: teachers.departmentId,
        departmentCode: departments.code,
        departmentName: departments.name,
        phone: teachers.phone,
        officeRoom: teachers.officeRoom,
      })
      .from(teachers)
      .innerJoin(users, eq(teachers.userId, users.id))
      .innerJoin(departments, eq(teachers.departmentId, departments.id))
      .orderBy(teachers.employeeId);

    const assignments = await db
      .select({
        id: teacherSubjects.id,
        teacherId: teacherSubjects.teacherId,
        subjectId: subjects.id,
        subjectCode: subjects.code,
        subjectName: subjects.name,
        sectionId: sections.id,
        sectionName: sections.name,
        scheduleSlot: teacherSubjects.scheduleSlot,
      })
      .from(teacherSubjects)
      .innerJoin(subjects, eq(teacherSubjects.subjectId, subjects.id))
      .innerJoin(sections, eq(teacherSubjects.sectionId, sections.id));

    return res.json({
      teachers: rows.map((t) => ({
        ...t,
        assignments: assignments.filter((a) => a.teacherId === t.id),
      })),
    });
  } catch (error) {
    console.error('List teachers error:', error);
    return res.status(500).json({ error: 'Failed to load faculty records.' });
  }
});

router.post('/teachers', async (req: AuthRequest, res) => {
  try {
    const {
      fullName,
      email,
      password,
      employeeId,
      designation,
      departmentId,
      phone,
      officeRoom,
    } = req.body;

    if (!fullName || !email || !employeeId || !departmentId) {
      return res.status(400).json({ error: 'Missing required faculty fields.' });
    }

    const hash = await bcrypt.hash(password || 'Outr@2026', 10);
    const [createdUser] = await db
      .insert(users)
      .values({
        uid: `cred_${generateSecureToken(12)}`,
        email: String(email).trim().toLowerCase(),
        fullName: String(fullName).trim(),
        passwordHash: hash,
        role: 'TEACHER',
        isActive: true,
      })
      .returning();

    const [createdTeacher] = await db
      .insert(teachers)
      .values({
        userId: createdUser.id,
        employeeId: String(employeeId).trim().toUpperCase(),
        designation: String(designation || 'Assistant Professor').trim(),
        departmentId: Number(departmentId),
        phone: phone ? String(phone).trim() : null,
        officeRoom: officeRoom ? String(officeRoom).trim() : null,
      })
      .returning();

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'TEACHER_CREATED',
      entityType: 'TEACHER',
      entityId: createdTeacher.id,
      metadata: { employeeId },
      ipAddress: getClientIp(req),
    });

    return res.status(201).json({ teacher: createdTeacher });
  } catch (error) {
    console.error('Create teacher error:', error);
    return res.status(500).json({ error: 'Failed to add faculty member.' });
  }
});

router.patch('/teachers/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { fullName, designation, departmentId, phone, officeRoom, isActive } =
      req.body;
    const [existing] = await db
      .select()
      .from(teachers)
      .where(eq(teachers.id, id))
      .limit(1);
    if (!existing) return res.status(404).json({ error: 'Teacher not found.' });

    if (fullName !== undefined || isActive !== undefined) {
      await db
        .update(users)
        .set({
          ...(fullName !== undefined ? { fullName: String(fullName).trim() } : {}),
          ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing.userId));
    }

    const [updated] = await db
      .update(teachers)
      .set({
        ...(designation !== undefined ? { designation: String(designation).trim() } : {}),
        ...(departmentId !== undefined ? { departmentId: Number(departmentId) } : {}),
        ...(phone !== undefined ? { phone: String(phone).trim() } : {}),
        ...(officeRoom !== undefined ? { officeRoom: String(officeRoom).trim() } : {}),
      })
      .where(eq(teachers.id, id))
      .returning();

    return res.json({ teacher: updated });
  } catch (error) {
    console.error('Update teacher error:', error);
    return res.status(500).json({ error: 'Failed to update faculty record.' });
  }
});

router.delete('/teachers/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid faculty ID.' });
    }
    const [existing] = await db
      .select()
      .from(teachers)
      .where(eq(teachers.id, id))
      .limit(1);
    if (!existing) return res.status(404).json({ error: 'Teacher not found.' });

    await db.transaction(async (tx) => {
      await tx
        .update(attendanceRecords)
        .set({ reviewedByUserId: null })
        .where(eq(attendanceRecords.reviewedByUserId, existing.userId));
      await tx
        .delete(attendanceSessions)
        .where(eq(attendanceSessions.teacherId, id));
      await tx
        .delete(teacherSubjects)
        .where(eq(teacherSubjects.teacherId, id));
      await tx.delete(teachers).where(eq(teachers.id, id));
      await tx.delete(users).where(eq(users.id, existing.userId));
    });

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'TEACHER_DELETED',
      entityType: 'TEACHER',
      entityId: id,
      metadata: { employeeId: existing.employeeId },
      ipAddress: getClientIp(req),
    });
    return res.json({ deleted: true });
  } catch (error) {
    console.error('Delete teacher error:', error);
    return res.status(500).json({ error: 'Failed to delete teacher.' });
  }
});

// DEPARTMENTS, PROGRAMS, SEMESTERS, SECTIONS, SUBJECTS
router.get('/academics', async (_req, res) => {
  try {
    const [depts, progs, sems, secs, subs] = await Promise.all([
      db.select().from(departments).orderBy(departments.code),
      db.select().from(academicPrograms).orderBy(academicPrograms.code),
      db.select().from(semesters).orderBy(semesters.number),
      db.select().from(sections).orderBy(sections.name),
      db.select().from(subjects).orderBy(subjects.code),
    ]);
    return res.json({
      departments: depts,
      programs: progs,
      semesters: sems,
      sections: secs,
      subjects: subs,
    });
  } catch (error) {
    console.error('Load academics error:', error);
    return res.status(500).json({ error: 'Failed to load academic structures.' });
  }
});

router.post('/departments', async (req: AuthRequest, res) => {
  try {
    const { code, name, hodName } = req.body;
    if (!code || !name) {
      return res.status(400).json({ error: 'Department code and name are required.' });
    }
    const [created] = await db
      .insert(departments)
      .values({
        code: String(code).trim().toUpperCase(),
        name: String(name).trim(),
        hodName: hodName ? String(hodName).trim() : null,
      })
      .returning();
    await recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'DEPARTMENT_CREATED',
      entityType: 'DEPARTMENT',
      entityId: created.id,
      ipAddress: getClientIp(req),
    });
    return res.status(201).json({ department: created });
  } catch (error) {
    console.error('Create department error:', error);
    return res.status(500).json({ error: 'Failed to create department.' });
  }
});

router.post('/subjects', async (req: AuthRequest, res) => {
  try {
    const { code, name, credits, departmentId, semesterId } = req.body;
    if (!code || !name || !departmentId || !semesterId) {
      return res.status(400).json({ error: 'All subject fields are required.' });
    }
    const [created] = await db
      .insert(subjects)
      .values({
        code: String(code).trim().toUpperCase(),
        name: String(name).trim(),
        credits: Number(credits) || 4,
        departmentId: Number(departmentId),
        semesterId: Number(semesterId),
      })
      .returning();
    await recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'SUBJECT_CREATED',
      entityType: 'SUBJECT',
      entityId: created.id,
      ipAddress: getClientIp(req),
    });
    return res.status(201).json({ subject: created });
  } catch (error) {
    console.error('Create subject error:', error);
    return res.status(500).json({ error: 'Failed to create subject.' });
  }
});

router.post('/teacher-subjects', async (req: AuthRequest, res) => {
  try {
    const { teacherId, subjectId, sectionId, defaultClassroomId, scheduleSlot } =
      req.body;
    const [created] = await db
      .insert(teacherSubjects)
      .values({
        teacherId: Number(teacherId),
        subjectId: Number(subjectId),
        sectionId: Number(sectionId),
        defaultClassroomId: defaultClassroomId ? Number(defaultClassroomId) : null,
        scheduleSlot: scheduleSlot ? String(scheduleSlot).trim() : null,
      })
      .returning();
    await recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'TEACHER_ASSIGNED_SUBJECT',
      entityType: 'TEACHER_SUBJECT',
      entityId: created.id,
      ipAddress: getClientIp(req),
    });
    return res.status(201).json({ assignment: created });
  } catch (error) {
    console.error('Assign teacher subject error:', error);
    return res.status(500).json({ error: 'Failed to assign subject to faculty.' });
  }
});

router.delete('/teacher-subjects/:id', async (req, res) => {
  try {
    await db
      .delete(teacherSubjects)
      .where(eq(teacherSubjects.id, Number(req.params.id)));
    return res.json({ deleted: true });
  } catch (error) {
    console.error('Delete assignment error:', error);
    return res.status(500).json({ error: 'Failed to remove assignment.' });
  }
});

// CLASSROOMS & GEOFENCING
router.get('/classrooms', async (_req, res) => {
  try {
    const rows = await db.select().from(classrooms).orderBy(classrooms.code);
    return res.json({ classrooms: rows });
  } catch (error) {
    console.error('List classrooms error:', error);
    return res.status(500).json({ error: 'Failed to load classrooms.' });
  }
});

router.post('/classrooms', async (req: AuthRequest, res) => {
  try {
    const {
      code,
      name,
      building,
      floor,
      latitude,
      longitude,
      radiusMeters,
      capacity,
    } = req.body;
    if (!code || !name || latitude == null || longitude == null) {
      return res
        .status(400)
        .json({ error: 'Classroom code, name, latitude, and longitude are required.' });
    }
    const [created] = await db
      .insert(classrooms)
      .values({
        code: String(code).trim().toUpperCase(),
        name: String(name).trim(),
        building: String(building || 'Main Academic Block').trim(),
        floor: String(floor || 'Ground Floor').trim(),
        latitude: Number(latitude),
        longitude: Number(longitude),
        radiusMeters: Number(radiusMeters) || 60,
        capacity: Number(capacity) || 70,
      })
      .returning();
    await recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'CLASSROOM_CREATED',
      entityType: 'CLASSROOM',
      entityId: created.id,
      metadata: { code: created.code, radiusMeters: created.radiusMeters },
      ipAddress: getClientIp(req),
    });
    return res.status(201).json({ classroom: created });
  } catch (error) {
    console.error('Create classroom error:', error);
    return res.status(500).json({ error: 'Failed to create classroom.' });
  }
});

router.patch('/classrooms/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { name, building, floor, latitude, longitude, radiusMeters, capacity } =
      req.body;
    const [updated] = await db
      .update(classrooms)
      .set({
        ...(name !== undefined ? { name: String(name).trim() } : {}),
        ...(building !== undefined ? { building: String(building).trim() } : {}),
        ...(floor !== undefined ? { floor: String(floor).trim() } : {}),
        ...(latitude !== undefined ? { latitude: Number(latitude) } : {}),
        ...(longitude !== undefined ? { longitude: Number(longitude) } : {}),
        ...(radiusMeters !== undefined ? { radiusMeters: Number(radiusMeters) } : {}),
        ...(capacity !== undefined ? { capacity: Number(capacity) } : {}),
      })
      .where(eq(classrooms.id, id))
      .returning();

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'GEOFENCE_UPDATED',
      entityType: 'CLASSROOM',
      entityId: id,
      metadata: { latitude, longitude, radiusMeters },
      ipAddress: getClientIp(req),
    });
    return res.json({ classroom: updated });
  } catch (error) {
    console.error('Update classroom error:', error);
    return res.status(500).json({ error: 'Failed to update classroom geofence.' });
  }
});

router.delete('/classrooms/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(classrooms).where(eq(classrooms.id, Number(req.params.id)));
    return res.json({ deleted: true });
  } catch (error) {
    console.error('Delete classroom error:', error);
    return res.status(500).json({ error: 'Classroom is referenced by sessions and cannot be deleted.' });
  }
});

// MONITORING SESSIONS & SECURITY LOGS
router.get('/sessions', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: attendanceSessions.id,
        sessionCode: attendanceSessions.sessionCode,
        status: attendanceSessions.status,
        durationMinutes: attendanceSessions.durationMinutes,
        startedAt: attendanceSessions.startedAt,
        expiresAt: attendanceSessions.expiresAt,
        subjectCode: subjects.code,
        subjectName: subjects.name,
        teacherName: users.fullName,
        classroomCode: classrooms.code,
        classroomName: classrooms.name,
        sectionName: sections.name,
      })
      .from(attendanceSessions)
      .innerJoin(subjects, eq(attendanceSessions.subjectId, subjects.id))
      .innerJoin(teachers, eq(attendanceSessions.teacherId, teachers.id))
      .innerJoin(users, eq(teachers.userId, users.id))
      .innerJoin(classrooms, eq(attendanceSessions.classroomId, classrooms.id))
      .innerJoin(sections, eq(attendanceSessions.sectionId, sections.id))
      .orderBy(desc(attendanceSessions.startedAt));

    const records = await db.select().from(attendanceRecords);
    const enriched = rows.map((s) => {
      const sRecs = records.filter((r) => r.sessionId === s.id);
      const present = sRecs.filter(
        (r) => r.status === 'PRESENT' || r.status === 'MANUAL_PRESENT'
      ).length;
      return {
        ...s,
        presentCount: present,
        totalRecords: sRecs.length,
      };
    });

    return res.json({ sessions: enriched });
  } catch (error) {
    console.error('Admin sessions error:', error);
    return res.status(500).json({ error: 'Failed to load sessions.' });
  }
});

router.get('/verification-logs', async (req, res) => {
  try {
    const outcome = req.query.outcome ? String(req.query.outcome) : null;
    const rows = await db
      .select({
        id: verificationLogs.id,
        stage: verificationLogs.stage,
        outcome: verificationLogs.outcome,
        reasonCode: verificationLogs.reasonCode,
        details: verificationLogs.details,
        ipAddress: verificationLogs.ipAddress,
        createdAt: verificationLogs.createdAt,
        studentName: users.fullName,
        studentEmail: users.email,
        sessionCode: attendanceSessions.sessionCode,
      })
      .from(verificationLogs)
      .leftJoin(users, eq(verificationLogs.userId, users.id))
      .leftJoin(
        attendanceSessions,
        eq(verificationLogs.sessionId, attendanceSessions.id)
      )
      .where(outcome ? eq(verificationLogs.outcome, outcome) : undefined)
      .orderBy(desc(verificationLogs.createdAt))
      .limit(150);

    return res.json({ logs: rows });
  } catch (error) {
    console.error('Verification logs error:', error);
    return res.status(500).json({ error: 'Failed to load verification logs.' });
  }
});

router.get('/audit-logs', async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(200);
    return res.json({ logs: rows });
  } catch (error) {
    console.error('Audit logs error:', error);
    return res.status(500).json({ error: 'Failed to load audit logs.' });
  }
});

// REPORTS
router.get('/reports', async (_req, res) => {
  try {
    const [allStudents, allSubjects, allRecords, allSessions] = await Promise.all([
      db
        .select({
          id: students.id,
          registrationNo: students.registrationNo,
          rollNumber: students.rollNumber,
          fullName: users.fullName,
          email: users.email,
          departmentCode: departments.code,
          sectionName: sections.name,
        })
        .from(students)
        .innerJoin(users, eq(students.userId, users.id))
        .innerJoin(departments, eq(students.departmentId, departments.id))
        .innerJoin(sections, eq(students.sectionId, sections.id)),
      db.select().from(subjects),
      db.select().from(attendanceRecords),
      db.select().from(attendanceSessions),
    ]);

    const studentReport = allStudents.map((st) => {
      const recs = allRecords.filter((r) => r.studentId === st.id);
      const present = recs.filter(
        (r) => r.status === 'PRESENT' || r.status === 'MANUAL_PRESENT'
      ).length;
      const total = recs.length;
      return {
        ...st,
        classesAttended: present,
        totalClasses: total,
        percentage: total > 0 ? Number(((present / total) * 100).toFixed(1)) : 0,
      };
    });

    const subjectReport = allSubjects.map((sub) => {
      const subSessIds = new Set(
        allSessions.filter((s) => s.subjectId === sub.id).map((s) => s.id)
      );
      const recs = allRecords.filter((r) => subSessIds.has(r.sessionId));
      const present = recs.filter(
        (r) => r.status === 'PRESENT' || r.status === 'MANUAL_PRESENT'
      ).length;
      return {
        ...sub,
        sessionsHeld: subSessIds.size,
        presentCount: present,
        totalMarked: recs.length,
        percentage:
          recs.length > 0 ? Number(((present / recs.length) * 100).toFixed(1)) : 0,
      };
    });

    return res.json({ studentReport, subjectReport });
  } catch (error) {
    console.error('Admin reports error:', error);
    return res.status(500).json({ error: 'Failed to generate institutional reports.' });
  }
});

// SETTINGS (including Official University Logo upload)
router.get('/settings', async (_req, res) => {
  try {
    const rows = await db.select().from(systemSettings);
    const map: Record<string, string> = {};
    for (const r of rows) map[r.key] = r.value;
    return res.json({ settings: map });
  } catch (error) {
    console.error('Load settings error:', error);
    return res.status(500).json({ error: 'Failed to load system settings.' });
  }
});

router.post('/settings', async (req: AuthRequest, res) => {
  try {
    const updates = req.body as Record<string, string>;
    for (const [key, value] of Object.entries(updates)) {
      if (typeof value !== 'string') continue;
      await db
        .insert(systemSettings)
        .values({ key, value, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: systemSettings.key,
          set: { value, updatedAt: new Date() },
        });
    }
    await recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'SETTINGS_UPDATED',
      entityType: 'SYSTEM_SETTINGS',
      metadata: { keys: Object.keys(updates) },
      ipAddress: getClientIp(req),
    });
    return res.json({ updated: true });
  } catch (error) {
    console.error('Update settings error:', error);
    return res.status(500).json({ error: 'Failed to update system settings.' });
  }
});

export default router;
