import { Router } from 'express';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  academicPrograms,
  attendanceRecords,
  attendanceSessions,
  classrooms,
  departments,
  qrTokens,
  sections,
  semesters,
  studentEnrollments,
  students,
  subjects,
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
router.use(requireAuth, requireRole('TEACHER', 'ADMIN'));

async function getTeacherForRequest(userId: number) {
  const [teacher] = await db
    .select()
    .from(teachers)
    .where(eq(teachers.userId, userId))
    .limit(1);
  return teacher;
}

// Auto-expire sessions whose expiresAt has passed
async function expireStaleSessions() {
  const active = await db
    .select()
    .from(attendanceSessions)
    .where(eq(attendanceSessions.status, 'ACTIVE'));
  const now = new Date();
  for (const s of active) {
    if (s.expiresAt < now) {
      await db
        .update(attendanceSessions)
        .set({ status: 'EXPIRED', closedAt: s.expiresAt })
        .where(eq(attendanceSessions.id, s.id));
    }
  }
}

// GET /api/teacher/dashboard
router.get('/dashboard', async (req: AuthRequest, res) => {
  try {
    await expireStaleSessions();
    const teacher = await getTeacherForRequest(req.user!.id);
    if (!teacher && req.user!.role !== 'ADMIN') {
      return res.status(404).json({ error: 'Faculty profile not found.' });
    }

    const assignments = teacher
      ? await db
          .select({
            id: teacherSubjects.id,
            subjectId: subjects.id,
            subjectCode: subjects.code,
            subjectName: subjects.name,
            credits: subjects.credits,
            sectionId: sections.id,
            sectionName: sections.name,
            defaultClassroomId: classrooms.id,
            classroomCode: classrooms.code,
            classroomName: classrooms.name,
            scheduleSlot: teacherSubjects.scheduleSlot,
          })
          .from(teacherSubjects)
          .innerJoin(subjects, eq(teacherSubjects.subjectId, subjects.id))
          .innerJoin(sections, eq(teacherSubjects.sectionId, sections.id))
          .leftJoin(
            classrooms,
            eq(teacherSubjects.defaultClassroomId, classrooms.id)
          )
          .where(eq(teacherSubjects.teacherId, teacher.id))
      : [];

    const subjectIds = assignments.map((a) => a.subjectId);
    const enrolledStudents =
      subjectIds.length > 0
        ? await db
            .select({ studentId: studentEnrollments.studentId })
            .from(studentEnrollments)
            .where(inArray(studentEnrollments.subjectId, subjectIds))
        : [];
    const uniqueStudentCount = new Set(
      enrolledStudents.map((e) => e.studentId)
    ).size;

    const mySessions = teacher
      ? await db
          .select({
            id: attendanceSessions.id,
            sessionCode: attendanceSessions.sessionCode,
            status: attendanceSessions.status,
            durationMinutes: attendanceSessions.durationMinutes,
            qrRotationSeconds: attendanceSessions.qrRotationSeconds,
            startedAt: attendanceSessions.startedAt,
            expiresAt: attendanceSessions.expiresAt,
            subjectId: subjects.id,
            subjectCode: subjects.code,
            subjectName: subjects.name,
            sectionName: sections.name,
            classroomId: classrooms.id,
            classroomCode: classrooms.code,
            classroomName: classrooms.name,
          })
          .from(attendanceSessions)
          .innerJoin(subjects, eq(attendanceSessions.subjectId, subjects.id))
          .innerJoin(sections, eq(attendanceSessions.sectionId, sections.id))
          .innerJoin(classrooms, eq(attendanceSessions.classroomId, classrooms.id))
          .where(eq(attendanceSessions.teacherId, teacher.id))
          .orderBy(desc(attendanceSessions.startedAt))
      : [];

    const sessionIds = mySessions.map((s) => s.id);
    const allRecs =
      sessionIds.length > 0
        ? await db
            .select()
            .from(attendanceRecords)
            .where(inArray(attendanceRecords.sessionId, sessionIds))
        : [];

    const subjectStats = assignments.map((a) => {
      const subSessions = mySessions.filter((s) => s.subjectId === a.subjectId);
      const subSessIds = new Set(subSessions.map((s) => s.id));
      const recs = allRecs.filter((r) => subSessIds.has(r.sessionId));
      const present = recs.filter(
        (r) => r.status === 'PRESENT' || r.status === 'MANUAL_PRESENT'
      ).length;
      return {
        subjectCode: a.subjectCode,
        subjectName: a.subjectName,
        sessionsHeld: subSessions.length,
        attendanceRate:
          recs.length > 0 ? Math.round((present / recs.length) * 100) : 0,
      };
    });

    const recentRecords =
      sessionIds.length > 0
        ? await db
            .select({
              id: attendanceRecords.id,
              status: attendanceRecords.status,
              verificationMethod: attendanceRecords.verificationMethod,
              faceScore: attendanceRecords.faceScore,
              distanceMeters: attendanceRecords.distanceMeters,
              markedAt: attendanceRecords.markedAt,
              studentName: users.fullName,
              registrationNo: students.registrationNo,
              sessionCode: attendanceSessions.sessionCode,
              subjectCode: subjects.code,
            })
            .from(attendanceRecords)
            .innerJoin(students, eq(attendanceRecords.studentId, students.id))
            .innerJoin(users, eq(students.userId, users.id))
            .innerJoin(
              attendanceSessions,
              eq(attendanceRecords.sessionId, attendanceSessions.id)
            )
            .innerJoin(subjects, eq(attendanceSessions.subjectId, subjects.id))
            .where(inArray(attendanceRecords.sessionId, sessionIds))
            .orderBy(desc(attendanceRecords.markedAt))
            .limit(10)
        : [];

    const [allClassrooms, allSections, allSemesters] = await Promise.all([
      db.select().from(classrooms).orderBy(classrooms.code),
      db
        .select({
          id: sections.id,
          name: sections.name,
          programCode: academicPrograms.code,
          programName: academicPrograms.name,
          semesterNumber: semesters.number,
        })
        .from(sections)
        .innerJoin(
          academicPrograms,
          eq(sections.programId, academicPrograms.id)
        )
        .innerJoin(semesters, eq(sections.semesterId, semesters.id))
        .orderBy(asc(sections.id)),
      db.select().from(semesters).orderBy(asc(semesters.number)),
    ]);

    return res.json({
      teacher,
      assignments,
      uniqueStudentCount,
      activeSessions: mySessions.filter((s) => s.status === 'ACTIVE'),
      recentSessions: mySessions.slice(0, 6),
      subjectStats,
      recentRecords,
      classrooms: allClassrooms,
      sections: allSections,
      semesters: allSemesters,
    });
  } catch (error) {
    console.error('Teacher dashboard error:', error);
    return res.status(500).json({ error: 'Failed to load teacher dashboard.' });
  }
});

// GET /api/teacher/classes
router.get('/classes', async (req: AuthRequest, res) => {
  try {
    const teacher = await getTeacherForRequest(req.user!.id);
    if (!teacher) return res.json({ classes: [] });

    const assignments = await db
      .select({
        id: teacherSubjects.id,
        subjectId: subjects.id,
        subjectCode: subjects.code,
        subjectName: subjects.name,
        credits: subjects.credits,
        sectionId: sections.id,
        sectionName: sections.name,
        defaultClassroomId: classrooms.id,
        classroomCode: classrooms.code,
        classroomName: classrooms.name,
        scheduleSlot: teacherSubjects.scheduleSlot,
      })
      .from(teacherSubjects)
      .innerJoin(subjects, eq(teacherSubjects.subjectId, subjects.id))
      .innerJoin(sections, eq(teacherSubjects.sectionId, sections.id))
      .leftJoin(
        classrooms,
        eq(teacherSubjects.defaultClassroomId, classrooms.id)
      )
      .where(eq(teacherSubjects.teacherId, teacher.id));

    const enrollments = await db.select().from(studentEnrollments);
    const enriched = assignments.map((a) => ({
      ...a,
      enrolledCount: enrollments.filter(
        (e) => e.subjectId === a.subjectId && e.sectionId === a.sectionId
      ).length,
    }));

    return res.json({ classes: enriched });
  } catch (error) {
    console.error('Teacher classes error:', error);
    return res.status(500).json({ error: 'Failed to load assigned classes.' });
  }
});

// GET /api/teacher/students
router.get('/students', async (req: AuthRequest, res) => {
  try {
    const teacher = await getTeacherForRequest(req.user!.id);
    if (!teacher) return res.json({ students: [] });

    const assignments = await db
      .select()
      .from(teacherSubjects)
      .where(eq(teacherSubjects.teacherId, teacher.id));

    const subjectIds = [...new Set(assignments.map((a) => a.subjectId))];
    if (subjectIds.length === 0) return res.json({ students: [] });

    const enrolled = await db
      .select({
        studentId: students.id,
        registrationNo: students.registrationNo,
        rollNumber: students.rollNumber,
        fullName: users.fullName,
        email: users.email,
        departmentCode: departments.code,
        sectionName: sections.name,
        subjectId: subjects.id,
        subjectCode: subjects.code,
        subjectName: subjects.name,
      })
      .from(studentEnrollments)
      .innerJoin(students, eq(studentEnrollments.studentId, students.id))
      .innerJoin(users, eq(students.userId, users.id))
      .innerJoin(departments, eq(students.departmentId, departments.id))
      .innerJoin(sections, eq(students.sectionId, sections.id))
      .innerJoin(subjects, eq(studentEnrollments.subjectId, subjects.id))
      .where(inArray(studentEnrollments.subjectId, subjectIds));

    const mySessions = await db
      .select()
      .from(attendanceSessions)
      .where(eq(attendanceSessions.teacherId, teacher.id));
    const mySessIds = mySessions.map((s) => s.id);
    const recs =
      mySessIds.length > 0
        ? await db
            .select()
            .from(attendanceRecords)
            .where(inArray(attendanceRecords.sessionId, mySessIds))
        : [];

    const enriched = enrolled.map((row) => {
      const subSessIds = new Set(
        mySessions
          .filter((s) => s.subjectId === row.subjectId)
          .map((s) => s.id)
      );
      const stRecs = recs.filter(
        (r) => r.studentId === row.studentId && subSessIds.has(r.sessionId)
      );
      const present = stRecs.filter(
        (r) => r.status === 'PRESENT' || r.status === 'MANUAL_PRESENT'
      ).length;
      const total = stRecs.length;
      return {
        ...row,
        presentCount: present,
        totalClasses: total,
        attendancePct:
          total > 0 ? Number(((present / total) * 100).toFixed(1)) : 100,
      };
    });

    return res.json({ students: enriched });
  } catch (error) {
    console.error('Teacher students error:', error);
    return res.status(500).json({ error: 'Failed to load student list.' });
  }
});

// POST /api/teacher/subjects (Create a brand-new subject and assign to the current faculty member)
router.post('/subjects', async (req: AuthRequest, res) => {
  try {
    const teacher = await getTeacherForRequest(req.user!.id);
    if (!teacher) {
      return res
        .status(403)
        .json({ error: 'Only faculty profiles can create and add subjects.' });
    }

    const {
      code,
      name,
      sectionId,
      semesterId,
      credits,
      defaultClassroomId,
      scheduleSlot,
    } = req.body as {
      code?: string;
      name?: string;
      sectionId?: number | string;
      semesterId?: number | string;
      credits?: number | string;
      defaultClassroomId?: number | string | null;
      scheduleSlot?: string;
    };

    const normalizedCode = String(code || '').trim().toUpperCase();
    const cleanName = String(name || '').trim();
    const parsedSectionId = Number(sectionId);
    const parsedSemesterId = Number(semesterId);

    if (normalizedCode.length < 2 || normalizedCode.length > 32) {
      return res.status(400).json({
        error: 'Subject code must be between 2 and 32 characters (e.g., CS-401).',
      });
    }
    if (cleanName.length < 2 || cleanName.length > 140) {
      return res.status(400).json({
        error: 'Subject name must be between 2 and 140 characters.',
      });
    }
    if (!Number.isInteger(parsedSectionId) || parsedSectionId <= 0) {
      return res.status(400).json({ error: 'Please select a valid section.' });
    }
    if (!Number.isInteger(parsedSemesterId) || parsedSemesterId <= 0) {
      return res.status(400).json({ error: 'Please select a valid semester.' });
    }

    const [sectionRow] = await db
      .select()
      .from(sections)
      .where(eq(sections.id, parsedSectionId))
      .limit(1);
    if (!sectionRow) {
      return res.status(404).json({ error: 'Selected section not found.' });
    }

    const [semesterRow] = await db
      .select()
      .from(semesters)
      .where(eq(semesters.id, parsedSemesterId))
      .limit(1);
    if (!semesterRow) {
      return res.status(404).json({ error: 'Selected semester not found.' });
    }

    const [existingSubject] = await db
      .select()
      .from(subjects)
      .where(sql`lower(${subjects.code}) = lower(${normalizedCode})`)
      .limit(1);

    if (existingSubject) {
      return res.status(409).json({
        error: `Subject code "${normalizedCode}" already exists (${existingSubject.name}). Please enter a brand-new subject code.`,
      });
    }

    let classroomRow: typeof classrooms.$inferSelect | undefined;
    if (defaultClassroomId) {
      const parsedRoomId = Number(defaultClassroomId);
      if (Number.isInteger(parsedRoomId) && parsedRoomId > 0) {
        const [room] = await db
          .select()
          .from(classrooms)
          .where(eq(classrooms.id, parsedRoomId))
          .limit(1);
        classroomRow = room;
      }
    }

    const cleanCredits = Math.min(Math.max(Math.round(Number(credits) || 4), 1), 10);
    const cleanSlot = scheduleSlot ? String(scheduleSlot).trim() : null;

    const [newSubject] = await db
      .insert(subjects)
      .values({
        code: normalizedCode,
        name: cleanName,
        credits: cleanCredits,
        departmentId: teacher.departmentId,
        semesterId: semesterRow.id,
      })
      .returning();

    const [newAssignment] = await db
      .insert(teacherSubjects)
      .values({
        teacherId: teacher.id,
        subjectId: newSubject.id,
        sectionId: sectionRow.id,
        defaultClassroomId: classroomRow ? classroomRow.id : null,
        scheduleSlot: cleanSlot,
      })
      .returning();

    // Auto-enroll students belonging to this section so they can attend immediately
    const sectionStudents = await db
      .select({ id: students.id })
      .from(students)
      .where(eq(students.sectionId, sectionRow.id));

    if (sectionStudents.length > 0) {
      await db
        .insert(studentEnrollments)
        .values(
          sectionStudents.map((st) => ({
            studentId: st.id,
            subjectId: newSubject.id,
            sectionId: sectionRow.id,
          }))
        )
        .onConflictDoNothing();
    }

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'TEACHER_SUBJECT_CREATED',
      entityType: 'SUBJECT',
      entityId: newSubject.id,
      metadata: {
        subjectCode: newSubject.code,
        subjectName: newSubject.name,
        sectionId: sectionRow.id,
        semesterId: semesterRow.id,
      },
      ipAddress: getClientIp(req),
    });

    return res.status(201).json({
      assignment: {
        id: newAssignment.id,
        subjectId: newSubject.id,
        subjectCode: newSubject.code,
        subjectName: newSubject.name,
        credits: newSubject.credits,
        sectionId: sectionRow.id,
        sectionName: sectionRow.name,
        defaultClassroomId: classroomRow?.id ?? null,
        classroomCode: classroomRow?.code ?? null,
        classroomName: classroomRow?.name ?? null,
        scheduleSlot: cleanSlot,
      },
    });
  } catch (error) {
    console.error('Create teacher subject error:', error);
    return res.status(500).json({ error: 'Failed to create subject.' });
  }
});

// POST /api/teacher/sessions/start
router.post('/sessions/start', async (req: AuthRequest, res) => {
  try {
    await expireStaleSessions();
    const teacher = await getTeacherForRequest(req.user!.id);
    if (!teacher) {
      return res.status(403).json({ error: 'Only faculty profiles can start sessions.' });
    }

    const {
      subjectId,
      sectionId,
      classroomId,
      geofenceRadiusMeters,
      durationMinutes,
      qrRotationSeconds,
    } = req.body;

    if (!subjectId || !sectionId || !classroomId) {
      return res
        .status(400)
        .json({ error: 'Subject, section, and classroom are required.' });
    }

    const [classroom] = await db
      .select()
      .from(classrooms)
      .where(eq(classrooms.id, Number(classroomId)))
      .limit(1);

    if (!classroom) {
      return res.status(404).json({ error: 'Selected classroom not found.' });
    }

    const effectiveRadius = geofenceRadiusMeters
      ? Math.min(Math.max(Math.round(Number(geofenceRadiusMeters)), 10), 1000)
      : classroom.radiusMeters;

    const durMins = Math.min(Math.max(Number(durationMinutes) || 10, 2), 120);
    const rotSecs = Math.min(Math.max(Number(qrRotationSeconds) || 20, 10), 60);

    const now = new Date();
    const expiresAt = new Date(now.getTime() + durMins * 60 * 1000);
    const sessionCode = `SES-${now
      .toISOString()
      .slice(0, 10)
      .replace(/-/g, '')}-${generateSecureToken(3).toUpperCase()}`;

    const [session] = await db
      .insert(attendanceSessions)
      .values({
        sessionCode,
        teacherId: teacher.id,
        subjectId: Number(subjectId),
        sectionId: Number(sectionId),
        classroomId: classroom.id,
        geofenceRadiusMeters: effectiveRadius,
        status: 'ACTIVE',
        durationMinutes: durMins,
        qrRotationSeconds: rotSecs,
        startedAt: now,
        expiresAt,
      })
      .returning();

    // Generate initial cryptographically secure QR token
    const qrTokenStr = generateSecureToken(32);
    const qrExpiresAt = new Date(
      Math.min(now.getTime() + (rotSecs + 8) * 1000, expiresAt.getTime())
    );
    const [qrToken] = await db
      .insert(qrTokens)
      .values({
        sessionId: session.id,
        token: qrTokenStr,
        nonce: generateSecureToken(12),
        issuedAt: now,
        expiresAt: qrExpiresAt,
      })
      .returning();

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'SESSION_STARTED',
      entityType: 'ATTENDANCE_SESSION',
      entityId: session.id,
      metadata: {
        sessionCode,
        durationMinutes: durMins,
        classroomId: classroom.id,
        geofenceRadiusMeters: effectiveRadius,
      },
      ipAddress: getClientIp(req),
    });

    return res.status(201).json({ session, qrToken });
  } catch (error) {
    console.error('Start session error:', error);
    return res.status(500).json({ error: 'Failed to start attendance session.' });
  }
});

// GET /api/teacher/sessions/:id/qr (Rotates QR token & returns live telemetry)
router.get('/sessions/:id/qr', async (req: AuthRequest, res) => {
  try {
    await expireStaleSessions();
    const sessionId = Number(req.params.id);
    const [sessionRow] = await db
      .select({
        id: attendanceSessions.id,
        sessionCode: attendanceSessions.sessionCode,
        status: attendanceSessions.status,
        durationMinutes: attendanceSessions.durationMinutes,
        qrRotationSeconds: attendanceSessions.qrRotationSeconds,
        geofenceRadiusMeters: attendanceSessions.geofenceRadiusMeters,
        startedAt: attendanceSessions.startedAt,
        expiresAt: attendanceSessions.expiresAt,
        subjectCode: subjects.code,
        subjectName: subjects.name,
        sectionName: sections.name,
        classroomCode: classrooms.code,
        classroomName: classrooms.name,
        classroomRadiusMeters: classrooms.radiusMeters,
      })
      .from(attendanceSessions)
      .innerJoin(subjects, eq(attendanceSessions.subjectId, subjects.id))
      .innerJoin(sections, eq(attendanceSessions.sectionId, sections.id))
      .innerJoin(classrooms, eq(attendanceSessions.classroomId, classrooms.id))
      .where(eq(attendanceSessions.id, sessionId))
      .limit(1);

    if (!sessionRow) return res.status(404).json({ error: 'Session not found.' });
    const session = {
      ...sessionRow,
      radiusMeters:
        sessionRow.geofenceRadiusMeters ?? sessionRow.classroomRadiusMeters,
    };

    const now = new Date();
    let currentQr = null;

    if (session.status === 'ACTIVE' && session.expiresAt > now) {
      // Check latest unrevoked QR token; issue a fresh one if missing or near expiry
      const [latestQr] = await db
        .select()
        .from(qrTokens)
        .where(
          and(
            eq(qrTokens.sessionId, sessionId),
            eq(qrTokens.isRevoked, false)
          )
        )
        .orderBy(desc(qrTokens.issuedAt))
        .limit(1);

      const rotMs = session.qrRotationSeconds * 1000;
      const shouldRotate =
        !latestQr ||
        now.getTime() - new Date(latestQr.issuedAt).getTime() >= rotMs ||
        latestQr.expiresAt <= now;

      if (shouldRotate) {
        // Leave a brief 5-second grace window on the previous token or revoke older ones
        const qrExpiresAt = new Date(
          Math.min(now.getTime() + rotMs + 8000, session.expiresAt.getTime())
        );
        const [newQr] = await db
          .insert(qrTokens)
          .values({
            sessionId,
            token: generateSecureToken(32),
            nonce: generateSecureToken(12),
            issuedAt: now,
            expiresAt: qrExpiresAt,
          })
          .returning();
        currentQr = newQr;
      } else {
        currentQr = latestQr;
      }
    }

    const [records, logs] = await Promise.all([
      db
        .select({
          id: attendanceRecords.id,
          status: attendanceRecords.status,
          faceScore: attendanceRecords.faceScore,
          distanceMeters: attendanceRecords.distanceMeters,
          markedAt: attendanceRecords.markedAt,
          studentName: users.fullName,
          registrationNo: students.registrationNo,
        })
        .from(attendanceRecords)
        .innerJoin(students, eq(attendanceRecords.studentId, students.id))
        .innerJoin(users, eq(students.userId, users.id))
        .where(eq(attendanceRecords.sessionId, sessionId))
        .orderBy(desc(attendanceRecords.markedAt)),
      db
        .select({
          id: verificationLogs.id,
          stage: verificationLogs.stage,
          outcome: verificationLogs.outcome,
          reasonCode: verificationLogs.reasonCode,
          details: verificationLogs.details,
          createdAt: verificationLogs.createdAt,
          studentName: users.fullName,
        })
        .from(verificationLogs)
        .leftJoin(users, eq(verificationLogs.userId, users.id))
        .where(eq(verificationLogs.sessionId, sessionId))
        .orderBy(desc(verificationLogs.createdAt))
        .limit(20),
    ]);

    return res.json({
      session,
      qrToken: currentQr
        ? {
            token: currentQr.token,
            nonce: currentQr.nonce,
            issuedAt: currentQr.issuedAt,
            expiresAt: currentQr.expiresAt,
            // QR Payload encoded inside QR code
            qrPayload: JSON.stringify({
              app: 'SMARTATTEND_OUTR',
              sid: session.id,
              tok: currentQr.token,
            }),
          }
        : null,
      records,
      verificationLogs: logs,
    });
  } catch (error) {
    console.error('Get session QR error:', error);
    return res.status(500).json({ error: 'Failed to generate live QR token.' });
  }
});

// POST /api/teacher/sessions/:id/stop
router.post('/sessions/:id/stop', async (req: AuthRequest, res) => {
  try {
    const sessionId = Number(req.params.id);
    const now = new Date();

    const [session] = await db
      .update(attendanceSessions)
      .set({ status: 'CLOSED', closedAt: now })
      .where(eq(attendanceSessions.id, sessionId))
      .returning();

    if (!session) return res.status(404).json({ error: 'Session not found.' });

    // Revoke all pending QR tokens
    await db
      .update(qrTokens)
      .set({ isRevoked: true })
      .where(eq(qrTokens.sessionId, sessionId));

    // Mark unmarked enrolled students as ABSENT when session closes
    const enrolled = await db
      .select()
      .from(studentEnrollments)
      .where(
        and(
          eq(studentEnrollments.subjectId, session.subjectId),
          eq(studentEnrollments.sectionId, session.sectionId)
        )
      );

    for (const enr of enrolled) {
      await db
        .insert(attendanceRecords)
        .values({
          sessionId,
          studentId: enr.studentId,
          status: 'ABSENT',
          verificationMethod: 'MULTI_FACTOR',
          livenessPassed: false,
          markedAt: now,
        })
        .onConflictDoNothing();
    }

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'SESSION_CLOSED',
      entityType: 'ATTENDANCE_SESSION',
      entityId: sessionId,
      ipAddress: getClientIp(req),
    });

    return res.json({ session });
  } catch (error) {
    console.error('Stop session error:', error);
    return res.status(500).json({ error: 'Failed to stop attendance session.' });
  }
});

// GET /api/teacher/sessions/:id/live
router.get('/sessions/:id/live', async (req: AuthRequest, res) => {
  try {
    await expireStaleSessions();
    const sessionId = Number(req.params.id);
    const [sessionRow] = await db
      .select({
        id: attendanceSessions.id,
        sessionCode: attendanceSessions.sessionCode,
        status: attendanceSessions.status,
        subjectId: attendanceSessions.subjectId,
        sectionId: attendanceSessions.sectionId,
        geofenceRadiusMeters: attendanceSessions.geofenceRadiusMeters,
        startedAt: attendanceSessions.startedAt,
        expiresAt: attendanceSessions.expiresAt,
        subjectCode: subjects.code,
        subjectName: subjects.name,
        sectionName: sections.name,
        classroomCode: classrooms.code,
        classroomName: classrooms.name,
        classroomRadiusMeters: classrooms.radiusMeters,
      })
      .from(attendanceSessions)
      .innerJoin(subjects, eq(attendanceSessions.subjectId, subjects.id))
      .innerJoin(sections, eq(attendanceSessions.sectionId, sections.id))
      .innerJoin(classrooms, eq(attendanceSessions.classroomId, classrooms.id))
      .where(eq(attendanceSessions.id, sessionId))
      .limit(1);

    if (!sessionRow) return res.status(404).json({ error: 'Session not found.' });
    const session = {
      ...sessionRow,
      radiusMeters:
        sessionRow.geofenceRadiusMeters ?? sessionRow.classroomRadiusMeters,
    };

    const roster = await db
      .select({
        studentId: students.id,
        registrationNo: students.registrationNo,
        rollNumber: students.rollNumber,
        fullName: users.fullName,
        email: users.email,
      })
      .from(studentEnrollments)
      .innerJoin(students, eq(studentEnrollments.studentId, students.id))
      .innerJoin(users, eq(students.userId, users.id))
      .where(
        and(
          eq(studentEnrollments.subjectId, session.subjectId),
          eq(studentEnrollments.sectionId, session.sectionId)
        )
      )
      .orderBy(students.registrationNo);

    const records = await db
      .select()
      .from(attendanceRecords)
      .where(eq(attendanceRecords.sessionId, sessionId));

    const logs = await db
      .select({
        id: verificationLogs.id,
        stage: verificationLogs.stage,
        outcome: verificationLogs.outcome,
        reasonCode: verificationLogs.reasonCode,
        details: verificationLogs.details,
        createdAt: verificationLogs.createdAt,
        studentName: users.fullName,
        registrationNo: students.registrationNo,
      })
      .from(verificationLogs)
      .leftJoin(users, eq(verificationLogs.userId, users.id))
      .leftJoin(students, eq(verificationLogs.studentId, students.id))
      .where(eq(verificationLogs.sessionId, sessionId))
      .orderBy(desc(verificationLogs.createdAt))
      .limit(50);

    const recByStudent = new Map(records.map((r) => [r.studentId, r]));
    const rosterStatus = roster.map((st) => {
      const r = recByStudent.get(st.studentId);
      return {
        ...st,
        status: r ? r.status : 'PENDING',
        verificationMethod: r?.verificationMethod || null,
        faceScore: r?.faceScore ?? null,
        distanceMeters: r?.distanceMeters ?? null,
        overrideReason: r?.overrideReason || null,
        markedAt: r?.markedAt || null,
      };
    });

    return res.json({ session, roster: rosterStatus, logs });
  } catch (error) {
    console.error('Live session monitor error:', error);
    return res.status(500).json({ error: 'Failed to load live monitor.' });
  }
});

// POST /api/teacher/sessions/:id/manual-review
router.post('/sessions/:id/manual-review', async (req: AuthRequest, res) => {
  try {
    const sessionId = Number(req.params.id);
    const { studentId, status, reason } = req.body as {
      studentId?: number;
      status?: 'MANUAL_PRESENT' | 'EXCUSED' | 'ABSENT';
      reason?: string;
    };

    if (!studentId || !status || !reason || reason.trim().length < 5) {
      return res.status(400).json({
        error:
          'Student ID, valid status (MANUAL_PRESENT, EXCUSED, ABSENT), and audit justification (min 5 chars) are required.',
      });
    }

    const now = new Date();
    const [record] = await db
      .insert(attendanceRecords)
      .values({
        sessionId,
        studentId: Number(studentId),
        status,
        verificationMethod: 'MANUAL_OVERRIDE',
        livenessPassed: false,
        overrideReason: reason.trim(),
        reviewedByUserId: req.user!.id,
        markedAt: now,
      })
      .onConflictDoUpdate({
        target: [attendanceRecords.sessionId, attendanceRecords.studentId],
        set: {
          status,
          verificationMethod: 'MANUAL_OVERRIDE',
          overrideReason: reason.trim(),
          reviewedByUserId: req.user!.id,
          markedAt: now,
        },
      })
      .returning();

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'MANUAL_ATTENDANCE_OVERRIDE',
      entityType: 'ATTENDANCE_RECORD',
      entityId: record.id,
      metadata: { sessionId, studentId, status, reason: reason.trim() },
      ipAddress: getClientIp(req),
    });

    return res.json({ record });
  } catch (error) {
    console.error('Manual review error:', error);
    return res.status(500).json({ error: 'Failed to save manual attendance review.' });
  }
});

// GET /api/teacher/history
router.get('/history', async (req: AuthRequest, res) => {
  try {
    await expireStaleSessions();
    const teacher = await getTeacherForRequest(req.user!.id);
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
        sectionName: sections.name,
        classroomCode: classrooms.code,
      })
      .from(attendanceSessions)
      .innerJoin(subjects, eq(attendanceSessions.subjectId, subjects.id))
      .innerJoin(sections, eq(attendanceSessions.sectionId, sections.id))
      .innerJoin(classrooms, eq(attendanceSessions.classroomId, classrooms.id))
      .where(teacher ? eq(attendanceSessions.teacherId, teacher.id) : undefined)
      .orderBy(desc(attendanceSessions.startedAt));

    const records = await db.select().from(attendanceRecords);
    const sessions = rows.map((s) => {
      const sRecs = records.filter((r) => r.sessionId === s.id);
      const present = sRecs.filter(
        (r) => r.status === 'PRESENT' || r.status === 'MANUAL_PRESENT'
      ).length;
      return {
        ...s,
        presentCount: present,
        totalStudents: sRecs.length,
        percentage:
          sRecs.length > 0
            ? Number(((present / sRecs.length) * 100).toFixed(1))
            : 0,
      };
    });

    return res.json({ sessions });
  } catch (error) {
    console.error('Teacher history error:', error);
    return res.status(500).json({ error: 'Failed to load attendance history.' });
  }
});

export default router;
