import { Router } from 'express';
import { and, desc, eq, inArray, or } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  academicPrograms,
  attendanceRecords,
  attendanceSessions,
  classrooms,
  departments,
  faceEnrollments,
  sections,
  semesters,
  studentEnrollments,
  students,
  subjects,
  teacherSubjects,
  users,
} from '../../db/schema.ts';
import {
  AuthRequest,
  getClientIp,
  recordAuditLog,
  requireAuth,
  requireRole,
} from '../middleware/auth.ts';
import { sha256Hex } from '../security.ts';

const router = Router();
router.use(requireAuth, requireRole('STUDENT'));

async function getStudentFullProfile(userId: number) {
  const [row] = await db
    .select({
      id: students.id,
      userId: students.userId,
      registrationNo: students.registrationNo,
      rollNumber: students.rollNumber,
      batchYear: students.batchYear,
      phone: students.phone,
      fullName: users.fullName,
      email: users.email,
      departmentId: departments.id,
      departmentCode: departments.code,
      departmentName: departments.name,
      programCode: academicPrograms.code,
      programName: academicPrograms.name,
      semesterId: semesters.id,
      semesterNumber: semesters.number,
      semesterName: semesters.name,
      sectionId: sections.id,
      sectionName: sections.name,
    })
    .from(students)
    .innerJoin(users, eq(students.userId, users.id))
    .innerJoin(departments, eq(students.departmentId, departments.id))
    .innerJoin(academicPrograms, eq(students.programId, academicPrograms.id))
    .innerJoin(semesters, eq(students.semesterId, semesters.id))
    .innerJoin(sections, eq(students.sectionId, sections.id))
    .where(eq(students.userId, userId))
    .limit(1);
  return row;
}

// GET /api/student/dashboard
router.get('/dashboard', async (req: AuthRequest, res) => {
  try {
    const profile = await getStudentFullProfile(req.user!.id);
    if (!profile) {
      return res.status(404).json({ error: 'Student academic profile not found.' });
    }

    const [faceEnrollment] = await db
      .select({
        id: faceEnrollments.id,
        templateHash: faceEnrollments.templateHash,
        consentTimestamp: faceEnrollments.consentTimestamp,
        retentionDays: faceEnrollments.retentionDays,
        enrolledAt: faceEnrollments.enrolledAt,
      })
      .from(faceEnrollments)
      .where(eq(faceEnrollments.studentId, profile.id))
      .limit(1);

    const enrolledSubjects = await db
      .select({
        subjectId: subjects.id,
        subjectCode: subjects.code,
        subjectName: subjects.name,
        credits: subjects.credits,
        sectionId: studentEnrollments.sectionId,
        sectionName: sections.name,
        sectionProgramName: academicPrograms.name,
      })
      .from(studentEnrollments)
      .innerJoin(subjects, eq(studentEnrollments.subjectId, subjects.id))
      .innerJoin(sections, eq(studentEnrollments.sectionId, sections.id))
      .innerJoin(academicPrograms, eq(sections.programId, academicPrograms.id))
      .where(eq(studentEnrollments.studentId, profile.id));

    const semesterSubjects = await db
      .select({
        subjectId: subjects.id,
        subjectCode: subjects.code,
        subjectName: subjects.name,
        credits: subjects.credits,
      })
      .from(subjects)
      .where(
        and(
          eq(subjects.departmentId, profile.departmentId),
          eq(subjects.semesterId, profile.semesterId)
        )
      );
    const offeredSectionRows =
      semesterSubjects.length > 0
        ? await db
            .select({
              subjectId: teacherSubjects.subjectId,
              sectionId: sections.id,
              sectionName: sections.name,
              programName: academicPrograms.name,
            })
            .from(teacherSubjects)
            .innerJoin(sections, eq(teacherSubjects.sectionId, sections.id))
            .innerJoin(
              academicPrograms,
              eq(sections.programId, academicPrograms.id)
            )
            .where(
              and(
                inArray(
                  teacherSubjects.subjectId,
                  semesterSubjects.map((subject) => subject.subjectId)
                ),
                eq(sections.semesterId, profile.semesterId)
              )
            )
        : [];
    const sectionOptionsBySubject = new Map<
      number,
      Map<
        number,
        { sectionId: number; sectionName: string; programName: string }
      >
    >();
    for (const section of offeredSectionRows) {
      const options =
        sectionOptionsBySubject.get(section.subjectId) ??
        new Map<
          number,
          { sectionId: number; sectionName: string; programName: string }
        >();
      options.set(section.sectionId, {
        sectionId: section.sectionId,
        sectionName: section.sectionName,
        programName: section.programName,
      });
      sectionOptionsBySubject.set(section.subjectId, options);
    }

    const enrolledSubjectIds = new Set(
      enrolledSubjects.map((subject) => subject.subjectId)
    );
    const enrollmentBySubjectId = new Map(
      enrolledSubjects.map((subject) => [subject.subjectId, subject])
    );
    const offeredSubjects = semesterSubjects.map((subject) => {
      const enrollment = enrollmentBySubjectId.get(subject.subjectId);
      const sectionsForSubject = Array.from(
        sectionOptionsBySubject.get(subject.subjectId)?.values() ?? []
      );
      return {
        ...subject,
        isEnrolled: enrolledSubjectIds.has(subject.subjectId),
        enrolledSectionId: enrollment?.sectionId ?? null,
        enrolledSectionName: enrollment
          ? `${enrollment.sectionProgramName} · Section ${enrollment.sectionName}`
          : null,
        sections:
          sectionsForSubject.length > 0
            ? sectionsForSubject
            : [
                {
                  sectionId: profile.sectionId,
                  sectionName: profile.sectionName,
                  programName: profile.programName,
                },
              ],
      };
    });

    const enrolledSessionConditions = enrolledSubjects.map((subject) =>
      and(
        eq(attendanceSessions.subjectId, subject.subjectId),
        eq(attendanceSessions.sectionId, subject.sectionId)
      )
    );
    const sessions =
      enrolledSessionConditions.length > 0
        ? await db
            .select({
              id: attendanceSessions.id,
              sessionCode: attendanceSessions.sessionCode,
              subjectId: attendanceSessions.subjectId,
              sectionId: attendanceSessions.sectionId,
              status: attendanceSessions.status,
              startedAt: attendanceSessions.startedAt,
              expiresAt: attendanceSessions.expiresAt,
              classroomCode: classrooms.code,
              classroomName: classrooms.name,
            })
            .from(attendanceSessions)
            .innerJoin(
              classrooms,
              eq(attendanceSessions.classroomId, classrooms.id)
            )
            .where(or(...enrolledSessionConditions))
            .orderBy(desc(attendanceSessions.startedAt))
        : [];

    const records = await db
      .select()
      .from(attendanceRecords)
      .where(eq(attendanceRecords.studentId, profile.id));

    const recordBySession = new Map(records.map((r) => [r.sessionId, r]));

    // Subject-wise statistics
    const subjectBreakdown = enrolledSubjects.map((sub) => {
      const subSessions = sessions.filter(
        (s) => s.subjectId === sub.subjectId && s.status !== 'ACTIVE'
      );
      const attended = subSessions.filter((s) => {
        const rec = recordBySession.get(s.id);
        return (
          rec && (rec.status === 'PRESENT' || rec.status === 'MANUAL_PRESENT')
        );
      }).length;
      // Also count active session if student already marked it
      const activeMarked = sessions.filter((s) => {
        if (s.subjectId !== sub.subjectId || s.status !== 'ACTIVE') return false;
        const rec = recordBySession.get(s.id);
        return (
          rec && (rec.status === 'PRESENT' || rec.status === 'MANUAL_PRESENT')
        );
      }).length;

      const total = subSessions.length + activeMarked;
      const present = attended + activeMarked;
      const missedSessions = subSessions
        .filter((s) => {
          const rec = recordBySession.get(s.id);
          return (
            !rec ||
            (rec.status !== 'PRESENT' &&
              rec.status !== 'MANUAL_PRESENT' &&
              rec.status !== 'EXCUSED')
          );
        })
        .map((s) => ({
          sessionCode: s.sessionCode,
          date: s.startedAt,
          classroomCode: s.classroomCode,
        }));

      return {
        ...sub,
        presentCount: present,
        totalClasses: total,
        percentage: total > 0 ? Number(((present / total) * 100).toFixed(1)) : 100,
        missedSessions,
      };
    });

    const totalPresent = subjectBreakdown.reduce(
      (acc, s) => acc + s.presentCount,
      0
    );
    const totalHeld = subjectBreakdown.reduce(
      (acc, s) => acc + s.totalClasses,
      0
    );
    const overallPct =
      totalHeld > 0 ? Number(((totalPresent / totalHeld) * 100).toFixed(1)) : 100;

    // Today's active & recent sessions
    const todayStr = new Date().toISOString().slice(0, 10);
    const activeSessions = sessions
      .filter(
        (s) => s.status === 'ACTIVE' && new Date(s.expiresAt) > new Date()
      )
      .map((s) => {
        const sub = enrolledSubjects.find((es) => es.subjectId === s.subjectId);
        const rec = recordBySession.get(s.id);
        return {
          ...s,
          subjectCode: sub?.subjectCode || '',
          subjectName: sub?.subjectName || '',
          alreadyMarked: Boolean(
            rec && (rec.status === 'PRESENT' || rec.status === 'MANUAL_PRESENT')
          ),
        };
      });

    const todayMarkedCount = records.filter(
      (r) =>
        new Date(r.markedAt).toISOString().slice(0, 10) === todayStr &&
        (r.status === 'PRESENT' || r.status === 'MANUAL_PRESENT')
    ).length;

    // 14-day attendance trend
    const trend = sessions
      .slice()
      .reverse()
      .map((s) => {
        const rec = recordBySession.get(s.id);
        const sub = enrolledSubjects.find((es) => es.subjectId === s.subjectId);
        const isPresent =
          rec && (rec.status === 'PRESENT' || rec.status === 'MANUAL_PRESENT');
        return {
          date: new Date(s.startedAt).toLocaleDateString('en-IN', {
            month: 'short',
            day: 'numeric',
          }),
          subject: sub?.subjectCode || '',
          statusValue: isPresent ? 100 : 0,
          status: isPresent ? 'Present' : 'Absent',
        };
      });

    const history = sessions.slice(0, 20).map((s) => {
      const rec = recordBySession.get(s.id);
      const sub = enrolledSubjects.find((es) => es.subjectId === s.subjectId);
      return {
        sessionId: s.id,
        sessionCode: s.sessionCode,
        subjectCode: sub?.subjectCode || '',
        subjectName: sub?.subjectName || '',
        classroomCode: s.classroomCode,
        startedAt: s.startedAt,
        status: rec?.status || (s.status === 'ACTIVE' ? 'PENDING' : 'ABSENT'),
        verificationMethod: rec?.verificationMethod || null,
        faceScore: rec?.faceScore ?? null,
        distanceMeters: rec?.distanceMeters ?? null,
        markedAt: rec?.markedAt || null,
      };
    });

    return res.json({
      profile,
      faceEnrollment: faceEnrollment || null,
      overallPct,
      totalPresent,
      totalHeld,
      todayMarkedCount,
      activeSessions,
      offeredSubjects,
      subjectBreakdown,
      trend,
      history,
    });
  } catch (error) {
    console.error('Student dashboard error:', error);
    return res.status(500).json({ error: 'Failed to load student dashboard.' });
  }
});

// POST /api/student/subjects/:subjectId/enroll
router.post('/subjects/:subjectId/enroll', async (req: AuthRequest, res) => {
  try {
    const subjectId = Number(req.params.subjectId);
    if (!Number.isInteger(subjectId) || subjectId <= 0) {
      return res.status(400).json({ error: 'A valid subject ID is required.' });
    }

    const profile = await getStudentFullProfile(req.user!.id);
    if (!profile) {
      return res.status(404).json({ error: 'Student academic profile not found.' });
    }

    const [offeredSubject] = await db
      .select({
        subjectId: subjects.id,
        subjectCode: subjects.code,
        subjectName: subjects.name,
      })
      .from(subjects)
      .where(
        and(
          eq(subjects.id, subjectId),
          eq(subjects.departmentId, profile.departmentId),
          eq(subjects.semesterId, profile.semesterId)
        )
      )
      .limit(1);

    if (!offeredSubject) {
      return res.status(403).json({
        error: 'This subject is not available in your department and semester.',
      });
    }

    const sectionId = Number(req.body?.sectionId);
    if (!Number.isInteger(sectionId) || sectionId <= 0) {
      return res.status(400).json({ error: 'A valid class section is required.' });
    }

    const [selectedSection] = await db
      .select({ id: sections.id })
      .from(sections)
      .where(
        and(
          eq(sections.id, sectionId),
          eq(sections.semesterId, profile.semesterId)
        )
      )
      .limit(1);
    if (!selectedSection) {
      return res.status(403).json({
        error: 'This class section is not available in your semester.',
      });
    }

    const [teacherAssignment] = await db
      .select({ id: teacherSubjects.id })
      .from(teacherSubjects)
      .where(
        and(
          eq(teacherSubjects.subjectId, subjectId),
          eq(teacherSubjects.sectionId, sectionId)
        )
      )
      .limit(1);
    if (!teacherAssignment) {
      const [semesterAssignment] = await db
        .select({ id: teacherSubjects.id })
        .from(teacherSubjects)
        .innerJoin(sections, eq(teacherSubjects.sectionId, sections.id))
        .where(
          and(
            eq(teacherSubjects.subjectId, subjectId),
            eq(sections.semesterId, profile.semesterId)
          )
        )
        .limit(1);
      if (semesterAssignment || sectionId !== profile.sectionId) {
        return res.status(403).json({
          error: 'This class section is not offered for the selected subject.',
        });
      }
    }

    const [existingEnrollment] = await db
      .select({
        id: studentEnrollments.id,
        sectionId: studentEnrollments.sectionId,
      })
      .from(studentEnrollments)
      .where(
        and(
          eq(studentEnrollments.studentId, profile.id),
          eq(studentEnrollments.subjectId, subjectId)
        )
      )
      .limit(1);

    if (existingEnrollment?.sectionId === sectionId) {
      return res.json({ enrolled: true, alreadyEnrolled: true });
    }

    if (existingEnrollment) {
      await db
        .update(studentEnrollments)
        .set({ sectionId })
        .where(eq(studentEnrollments.id, existingEnrollment.id));
    } else {
      const [enrollment] = await db
        .insert(studentEnrollments)
        .values({
          studentId: profile.id,
          subjectId,
          sectionId,
        })
        .onConflictDoNothing()
        .returning({ id: studentEnrollments.id });

      if (!enrollment) {
        return res.json({ enrolled: true, alreadyEnrolled: true });
      }
    }

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: existingEnrollment
        ? 'STUDENT_SUBJECT_SECTION_CHANGED'
        : 'STUDENT_SUBJECT_ENROLLED',
      entityType: 'SUBJECT',
      entityId: subjectId,
      metadata: { subjectCode: offeredSubject.subjectCode, sectionId },
      ipAddress: getClientIp(req),
    });

    return res.status(existingEnrollment ? 200 : 201).json({
      enrolled: true,
      alreadyEnrolled: false,
      subject: offeredSubject,
    });
  } catch (error) {
    console.error('Subject enrollment error:', error);
    return res.status(500).json({ error: 'Failed to enroll in this subject.' });
  }
});

// GET /api/student/face-enrollment
router.get('/face-enrollment', async (req: AuthRequest, res) => {
  try {
    const [st] = await db
      .select()
      .from(students)
      .where(eq(students.userId, req.user!.id))
      .limit(1);
    if (!st) return res.status(404).json({ error: 'Student not found.' });

    const [fe] = await db
      .select({
        id: faceEnrollments.id,
        templateHash: faceEnrollments.templateHash,
        consentGiven: faceEnrollments.consentGiven,
        consentTimestamp: faceEnrollments.consentTimestamp,
        retentionDays: faceEnrollments.retentionDays,
        enrolledAt: faceEnrollments.enrolledAt,
        updatedAt: faceEnrollments.updatedAt,
      })
      .from(faceEnrollments)
      .where(eq(faceEnrollments.studentId, st.id))
      .limit(1);

    return res.json({ enrollment: fe || null });
  } catch (error) {
    console.error('Get face enrollment error:', error);
    return res.status(500).json({ error: 'Failed to load biometric enrollment status.' });
  }
});

// POST /api/student/face-enrollment (Stores normalized mathematical descriptor ONLY, never raw image)
router.post('/face-enrollment', async (req: AuthRequest, res) => {
  try {
    const { descriptor, consentGiven, livenessVerified, livenessSummary } =
      req.body as {
        descriptor?: unknown;
        consentGiven?: boolean;
        livenessVerified?: boolean;
        livenessSummary?: {
          completedSteps?: string[];
        };
      };

    if (!consentGiven) {
      return res.status(400).json({
        error:
          'Explicit biometric data consent must be acknowledged prior to enrollment.',
      });
    }

    if (
      !Array.isArray(descriptor) ||
      descriptor.length < 32 ||
      descriptor.length > 512 ||
      !descriptor.every((v) => typeof v === 'number' && Number.isFinite(v))
    ) {
      return res.status(400).json({
        error:
          'Valid finite facial biometric descriptor vector (32–512 dimensions) is required.',
      });
    }

    const norm = Math.sqrt(
      descriptor.reduce((acc, v) => acc + Number(v) * Number(v), 0)
    );
    if (!Number.isFinite(norm) || norm <= 0.01) {
      return res.status(400).json({
        error: 'Captured facial descriptor had insufficient signal quality. Please retry under better lighting.',
      });
    }

    const [st] = await db
      .select()
      .from(students)
      .where(eq(students.userId, req.user!.id))
      .limit(1);
    if (!st) return res.status(404).json({ error: 'Student profile not found.' });

    const cleanVec = descriptor.map((n) =>
      Number((Number(n) / norm).toFixed(6))
    );
    const descriptorJson = JSON.stringify(cleanVec);
    const templateHash = sha256Hex(descriptorJson);
    const now = new Date();

    const [saved] = await db
      .insert(faceEnrollments)
      .values({
        studentId: st.id,
        descriptorJson,
        templateHash,
        consentGiven: true,
        consentTimestamp: now,
        retentionDays: 365,
        enrolledAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: faceEnrollments.studentId,
        set: {
          descriptorJson,
          templateHash,
          consentGiven: true,
          consentTimestamp: now,
          updatedAt: now,
        },
      })
      .returning({
        id: faceEnrollments.id,
        templateHash: faceEnrollments.templateHash,
        consentGiven: faceEnrollments.consentGiven,
        consentTimestamp: faceEnrollments.consentTimestamp,
        retentionDays: faceEnrollments.retentionDays,
        enrolledAt: faceEnrollments.enrolledAt,
        updatedAt: faceEnrollments.updatedAt,
      });

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'FACE_BIOMETRIC_ENROLLED',
      entityType: 'FACE_ENROLLMENT',
      entityId: saved.id,
      metadata: {
        templateHash: saved.templateHash.slice(0, 16),
        livenessVerified: Boolean(livenessVerified),
        completedSteps: livenessSummary?.completedSteps || [],
      },
      ipAddress: getClientIp(req),
    });

    return res.status(201).json({ enrollment: saved });
  } catch (error) {
    console.error('Face enrollment error:', error);
    return res.status(500).json({ error: 'Failed to store biometric template.' });
  }
});

// DELETE /api/student/face-enrollment (Data Retention & Right-to-Erasure)
router.delete('/face-enrollment', async (req: AuthRequest, res) => {
  try {
    const [st] = await db
      .select()
      .from(students)
      .where(eq(students.userId, req.user!.id))
      .limit(1);
    if (!st) return res.status(404).json({ error: 'Student not found.' });

    await db
      .delete(faceEnrollments)
      .where(eq(faceEnrollments.studentId, st.id));

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'FACE_BIOMETRIC_DELETED',
      entityType: 'STUDENT',
      entityId: st.id,
      ipAddress: getClientIp(req),
    });

    return res.json({ deleted: true });
  } catch (error) {
    console.error('Delete face enrollment error:', error);
    return res.status(500).json({ error: 'Failed to erase biometric template.' });
  }
});

export default router;
