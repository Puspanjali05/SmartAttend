import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { eq, or, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  academicPrograms,
  courses,
  degrees,
  departments,
  faceEnrollments,
  schools,
  sections,
  semesters,
  students,
  studentEnrollments,
  subjects,
  teachers,
  users,
} from '../../db/schema.ts';
import { adminAuth } from '../../lib/firebase-admin.ts';
import { ensureDatabaseSeeded } from '../seed.ts';
import { sendPasswordResetEmail } from '../mailer.ts';
import {
  generateSecureToken,
  sha256Hex,
  signAccessToken,
} from '../security.ts';
import {
  AuthRequest,
  getClientIp,
  recordAuditLog,
  requireAuth,
  UserRole,
} from '../middleware/auth.ts';

const router = Router();

async function buildUserResponse(user: typeof users.$inferSelect) {
  let studentProfile = null;
  let teacherProfile = null;
  let faceEnrolled = false;

  if (user.role === 'STUDENT') {
    const [st] = await db
      .select()
      .from(students)
      .where(eq(students.userId, user.id))
      .limit(1);
    if (st) {
      const [schoolRow, degreeRow, courseRow, semRow] = await Promise.all([
        st.schoolId
          ? db.select().from(schools).where(eq(schools.id, st.schoolId)).limit(1)
          : Promise.resolve([]),
        st.degreeId
          ? db.select().from(degrees).where(eq(degrees.id, st.degreeId)).limit(1)
          : Promise.resolve([]),
        st.courseId
          ? db.select().from(courses).where(eq(courses.id, st.courseId)).limit(1)
          : Promise.resolve([]),
        db.select().from(semesters).where(eq(semesters.id, st.semesterId)).limit(1),
      ]);
      studentProfile = {
        ...st,
        schoolName: schoolRow[0]?.name ?? null,
        degreeName: degreeRow[0]?.name ?? null,
        courseName: courseRow[0]?.name ?? null,
        semesterName: semRow[0]?.name ?? null,
      };
      const [fe] = await db
        .select({ id: faceEnrollments.id, enrolledAt: faceEnrollments.enrolledAt })
        .from(faceEnrollments)
        .where(eq(faceEnrollments.studentId, st.id))
        .limit(1);
      faceEnrolled = Boolean(fe);
    }
  } else if (user.role === 'TEACHER') {
    const [tc] = await db
      .select()
      .from(teachers)
      .where(eq(teachers.userId, user.id))
      .limit(1);
    if (tc) teacherProfile = tc;
  }

  return {
    id: user.id,
    uid: user.uid,
    email: user.email,
    fullName: user.fullName,
    role: user.role as UserRole,
    isActive: user.isActive,
    studentProfile,
    teacherProfile,
    faceEnrolled,
  };
}

const ROLE_DISPLAY_NAMES: Record<UserRole, string> = {
  ADMIN: 'Administrator',
  TEACHER: 'Faculty',
  STUDENT: 'Student',
};

// POST /api/auth/login (Email, Student Reg No., or Faculty Employee ID + Password)
router.post('/login', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const { identifier, password, expectedRole } = req.body as {
      identifier?: string;
      password?: string;
      expectedRole?: UserRole;
    };

    if (!identifier || !password) {
      return res
        .status(400)
        .json({
          error:
            expectedRole === 'STUDENT'
              ? 'Registration number and password are required.'
              : 'Email ID and password are required.',
        });
    }

    const trimmedId = identifier.trim();
    const cleanId = trimmedId.toLowerCase();

    if (expectedRole === 'STUDENT' && trimmedId.includes('@')) {
      return res
        .status(400)
        .json({ error: 'Students must sign in with their registration number, not email.' });
    }

    if ((expectedRole === 'TEACHER' || expectedRole === 'ADMIN') && !trimmedId.includes('@')) {
      return res
        .status(400)
        .json({ error: 'Please sign in using your email ID.' });
    }

    let user: typeof users.$inferSelect | undefined;

    if (expectedRole === 'STUDENT') {
      const [studentMatch] = await db
        .select()
        .from(students)
        .where(eq(sql`lower(${students.registrationNo})`, cleanId))
        .limit(1);
      if (studentMatch) {
        const [u] = await db
          .select()
          .from(users)
          .where(eq(users.id, studentMatch.userId))
          .limit(1);
        user = u;
      }
    } else {
      const [emailMatch] = await db
        .select()
        .from(users)
        .where(or(eq(users.email, cleanId)))
        .limit(1);
      user = emailMatch;

      // Also allow login by student registration number when expectedRole is not specified
      if (!user && !expectedRole) {
        const [studentMatch] = await db
          .select()
          .from(students)
          .where(eq(sql`lower(${students.registrationNo})`, cleanId))
          .limit(1);
        if (studentMatch) {
          const [u] = await db
            .select()
            .from(users)
            .where(eq(users.id, studentMatch.userId))
            .limit(1);
          user = u;
        }
      }
    }

    if (!user || !user.passwordHash) {
      return res.status(401).json({
        error:
          expectedRole === 'STUDENT'
            ? 'Invalid registration number or password.'
            : 'Invalid email ID or password.',
      });
    }

    if (!user.isActive) {
      return res
        .status(403)
        .json({ error: 'Your account has been deactivated by OUTR Admin.' });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({
        error:
          expectedRole === 'STUDENT'
            ? 'Invalid registration number or password.'
            : 'Invalid email ID or password.',
      });
    }

    if (
      expectedRole &&
      ['ADMIN', 'TEACHER', 'STUDENT'].includes(expectedRole) &&
      user.role !== expectedRole
    ) {
      const actualLabel = ROLE_DISPLAY_NAMES[user.role as UserRole] || user.role;
      const requestedLabel = ROLE_DISPLAY_NAMES[expectedRole];
      return res.status(403).json({
        error: `This account is not registered as ${requestedLabel}. Please switch to the ${actualLabel} login tab.`,
      });
    }

    const [updatedUser] = await db
      .update(users)
      .set({ lastLoginAt: new Date(), updatedAt: new Date() })
      .where(eq(users.id, user.id))
      .returning();

    const token = signAccessToken({
      sub: updatedUser.uid,
      userId: updatedUser.id,
      email: updatedUser.email,
      role: updatedUser.role as UserRole,
    });

    await recordAuditLog({
      actorUserId: updatedUser.id,
      actorEmail: updatedUser.email,
      actorRole: updatedUser.role,
      action: 'USER_LOGIN',
      entityType: 'USER',
      entityId: updatedUser.id,
      ipAddress: getClientIp(req),
    });

    return res.json({
      token,
      user: await buildUserResponse(updatedUser),
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Authentication service failed.' });
  }
});

// POST /api/auth/register (Student Registration with Cascading Academic Master Keys)
router.post('/register', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const {
      fullName,
      email,
      password,
      registrationNo,
      rollNumber,
      schoolId,
      school_id,
      degreeId,
      degree_id,
      courseId,
      course_id,
      semesterId,
      semester_id,
      departmentId,
      programId,
      sectionId,
      phone,
      batchYear,
    } = req.body;

    const resolvedSchoolId = Number(schoolId ?? school_id);
    const resolvedDegreeId = Number(degreeId ?? degree_id);
    const resolvedCourseId = Number(courseId ?? course_id);
    const resolvedSemesterId = Number(semesterId ?? semester_id);

    if (
      !fullName ||
      !email ||
      !password ||
      !registrationNo ||
      !Number.isFinite(resolvedSchoolId) ||
      resolvedSchoolId <= 0 ||
      !Number.isFinite(resolvedDegreeId) ||
      resolvedDegreeId <= 0 ||
      !Number.isFinite(resolvedCourseId) ||
      resolvedCourseId <= 0 ||
      !Number.isFinite(resolvedSemesterId) ||
      resolvedSemesterId <= 0
    ) {
      return res.status(400).json({
        error:
          'Full name, email address, registration number, password, and complete academic information (School, Degree, Course, Semester) are required.',
      });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      return res.status(400).json({
        error: 'Please enter a valid email address.',
      });
    }

    if (String(password).length < 6) {
      return res
        .status(400)
        .json({ error: 'Password must be at least 6 characters.' });
    }

    // Validate relational academic combination against master tables
    const [[schoolRow], [degreeRow], [courseRow], [semesterRow]] = await Promise.all([
      db.select().from(schools).where(eq(schools.id, resolvedSchoolId)).limit(1),
      db.select().from(degrees).where(eq(degrees.id, resolvedDegreeId)).limit(1),
      db.select().from(courses).where(eq(courses.id, resolvedCourseId)).limit(1),
      db.select().from(semesters).where(eq(semesters.id, resolvedSemesterId)).limit(1),
    ]);

    if (!schoolRow || !degreeRow || !courseRow || !semesterRow) {
      return res.status(400).json({
        error: 'Selected academic School, Degree, Course, or Semester does not exist.',
      });
    }

    if (
      courseRow.schoolId !== schoolRow.id ||
      courseRow.degreeId !== degreeRow.id
    ) {
      return res.status(400).json({
        error:
          'Invalid academic combination: the selected Branch / Course does not belong to the chosen School and Degree.',
      });
    }

    if (semesterRow.number < 1 || semesterRow.number > 10) {
      return res.status(400).json({
        error: `Invalid semester selected. Allowed range is 1st Semester to 10th Semester.`,
      });
    }

    const cleanReg = String(registrationNo).trim();

    const [existingEmail] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, cleanEmail))
      .limit(1);
    if (existingEmail) {
      return res
        .status(409)
        .json({ error: 'An account with this email address already exists.' });
    }

    const [existingReg] = await db
      .select({ id: students.id })
      .from(students)
      .where(eq(students.registrationNo, cleanReg))
      .limit(1);
    if (existingReg) {
      return res
        .status(409)
        .json({ error: 'This OUTR registration number is already registered.' });
    }

    // Resolve legacy compatibility foreign keys cleanly for department/program/section
    const [fallbackDept] = await db.select().from(departments).limit(1);
    const resolvedDeptId =
      Number(departmentId) || schoolRow.departmentId || fallbackDept?.id;

    let resolvedProgramId = Number(programId);
    if (!Number.isFinite(resolvedProgramId) || resolvedProgramId <= 0) {
      const [matchingProg] = await db
        .select()
        .from(academicPrograms)
        .where(eq(academicPrograms.departmentId, resolvedDeptId))
        .limit(1);
      const [fallbackProg] = matchingProg
        ? [matchingProg]
        : await db.select().from(academicPrograms).limit(1);
      resolvedProgramId = fallbackProg?.id;
    }

    let resolvedSectionId = Number(sectionId);
    if (!Number.isFinite(resolvedSectionId) || resolvedSectionId <= 0) {
      const [fallbackSec] = await db.select().from(sections).limit(1);
      resolvedSectionId = fallbackSec?.id;
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const uid = `cred_${generateSecureToken(12)}`;
    const resolvedRollNumber =
      rollNumber && String(rollNumber).trim()
        ? String(rollNumber).trim().toUpperCase()
        : cleanReg.toUpperCase();

    const [createdUser] = await db
      .insert(users)
      .values({
        uid,
        email: cleanEmail,
        fullName: String(fullName).trim(),
        passwordHash,
        role: 'STUDENT',
        isActive: true,
        lastLoginAt: new Date(),
      })
      .returning();

    const [createdStudent] = await db
      .insert(students)
      .values({
        userId: createdUser.id,
        registrationNo: cleanReg,
        rollNumber: resolvedRollNumber,
        departmentId: resolvedDeptId,
        programId: resolvedProgramId,
        schoolId: schoolRow.id,
        degreeId: degreeRow.id,
        courseId: courseRow.id,
        semesterId: semesterRow.id,
        sectionId: resolvedSectionId,
        phone: phone ? String(phone).trim() : null,
        batchYear: Number(batchYear) || new Date().getFullYear(),
      })
      .returning();

    // Auto-enroll in department/semester subjects when matching subjects exist
    const matchingSubjects = await db
      .select()
      .from(subjects)
      .where(eq(subjects.semesterId, semesterRow.id));

    for (const sub of matchingSubjects) {
      if (sub.departmentId === resolvedDeptId) {
        await db
          .insert(studentEnrollments)
          .values({
            studentId: createdStudent.id,
            subjectId: sub.id,
            sectionId: resolvedSectionId,
          })
          .onConflictDoNothing();
      }
    }

    const token = signAccessToken({
      sub: createdUser.uid,
      userId: createdUser.id,
      email: createdUser.email,
      role: 'STUDENT',
    });

    await recordAuditLog({
      actorUserId: createdUser.id,
      actorEmail: createdUser.email,
      actorRole: 'STUDENT',
      action: 'STUDENT_REGISTERED',
      entityType: 'STUDENT',
      entityId: createdStudent.id,
      metadata: {
        registrationNo: cleanReg,
        school_id: schoolRow.id,
        degree_id: degreeRow.id,
        course_id: courseRow.id,
        semester_id: semesterRow.id,
      },
      ipAddress: getClientIp(req),
    });

    return res.status(201).json({
      token,
      user: await buildUserResponse(createdUser),
    });
  } catch (error) {
    console.error('Registration error:', error);
    return res.status(500).json({ error: 'Student registration failed.' });
  }
});

// POST /api/auth/register-faculty (Faculty Self-Registration)
router.post('/register-faculty', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const {
      fullName,
      email,
      password,
      schoolId,
      school_id,
      departmentId,
      designation,
      phone,
      officeRoom,
    } = req.body;

    const resolvedSchoolId = Number(schoolId ?? school_id);
    const resolvedInputDeptId = Number(departmentId);

    if (
      !fullName ||
      !email ||
      !password ||
      ((!Number.isFinite(resolvedSchoolId) || resolvedSchoolId <= 0) &&
        (!Number.isFinite(resolvedInputDeptId) || resolvedInputDeptId <= 0))
    ) {
      return res.status(400).json({
        error:
          'Full name, email address, School / Department, and password are required.',
      });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      return res.status(400).json({
        error: 'Please enter a valid email address.',
      });
    }

    if (String(password).length < 6) {
      return res
        .status(400)
        .json({ error: 'Password must be at least 6 characters.' });
    }

    let resolvedDeptId: number | null = null;
    let resolvedSchoolName: string | null = null;

    if (Number.isFinite(resolvedSchoolId) && resolvedSchoolId > 0) {
      const [schoolRow] = await db
        .select()
        .from(schools)
        .where(eq(schools.id, resolvedSchoolId))
        .limit(1);
      if (!schoolRow) {
        return res.status(400).json({
          error: 'Selected School / Department does not exist.',
        });
      }
      resolvedSchoolName = schoolRow.name;
      resolvedDeptId = schoolRow.departmentId;
    }

    if (!resolvedDeptId && Number.isFinite(resolvedInputDeptId) && resolvedInputDeptId > 0) {
      const [deptRow] = await db
        .select()
        .from(departments)
        .where(eq(departments.id, resolvedInputDeptId))
        .limit(1);
      if (deptRow) resolvedDeptId = deptRow.id;
    }

    if (!resolvedDeptId) {
      const [fallbackDept] = await db.select().from(departments).limit(1);
      resolvedDeptId = fallbackDept?.id ?? null;
    }

    if (!resolvedDeptId) {
      return res.status(400).json({
        error: 'Unable to resolve academic department for the selected school.',
      });
    }

    const [existingEmail] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, cleanEmail))
      .limit(1);
    if (existingEmail) {
      return res
        .status(409)
        .json({ error: 'An account with this email address already exists.' });
    }

    // Generate a unique internal faculty identifier so Employee ID is not required from the user
    let generatedEmployeeId = `OUTR-FAC-${generateSecureToken(3).toUpperCase()}`;
    for (let attempt = 0; attempt < 5; attempt++) {
      const [dup] = await db
        .select({ id: teachers.id })
        .from(teachers)
        .where(eq(teachers.employeeId, generatedEmployeeId))
        .limit(1);
      if (!dup) break;
      generatedEmployeeId = `OUTR-FAC-${generateSecureToken(4).toUpperCase()}`;
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const uid = `cred_${generateSecureToken(12)}`;
    const cleanDesignation =
      designation && String(designation).trim()
        ? String(designation).trim()
        : 'Assistant Professor';

    const [createdUser] = await db
      .insert(users)
      .values({
        uid,
        email: cleanEmail,
        fullName: String(fullName).trim(),
        passwordHash,
        role: 'TEACHER',
        isActive: true,
        lastLoginAt: new Date(),
      })
      .returning();

    const [createdTeacher] = await db
      .insert(teachers)
      .values({
        userId: createdUser.id,
        employeeId: generatedEmployeeId,
        designation: cleanDesignation,
        departmentId: resolvedDeptId,
        phone: phone ? String(phone).trim() : null,
        officeRoom: officeRoom ? String(officeRoom).trim() : null,
      })
      .returning();

    const token = signAccessToken({
      sub: createdUser.uid,
      userId: createdUser.id,
      email: createdUser.email,
      role: 'TEACHER',
    });

    await recordAuditLog({
      actorUserId: createdUser.id,
      actorEmail: createdUser.email,
      actorRole: 'TEACHER',
      action: 'FACULTY_REGISTERED',
      entityType: 'TEACHER',
      entityId: createdTeacher.id,
      metadata: {
        schoolId: resolvedSchoolId || null,
        schoolName: resolvedSchoolName,
        designation: cleanDesignation,
      },
      ipAddress: getClientIp(req),
    });

    return res.status(201).json({
      token,
      user: await buildUserResponse(createdUser),
    });
  } catch (error) {
    console.error('Faculty registration error:', error);
    return res.status(500).json({ error: 'Faculty registration failed.' });
  }
});

// POST /api/auth/firebase-sync (Google Sign-In via Firebase Auth)
router.post('/firebase-sync', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing Firebase ID token.' });
    }
    const idToken = authHeader.split('Bearer ')[1].trim();
    const decoded = await adminAuth.verifyIdToken(idToken);
    const email = (decoded.email || '').toLowerCase();
    const uid = decoded.uid;

    let [user] = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    if (!user && email) {
      const [byEmail] = await db
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      if (byEmail) {
        const [updated] = await db
          .update(users)
          .set({ uid, lastLoginAt: new Date(), updatedAt: new Date() })
          .where(eq(users.id, byEmail.id))
          .returning();
        user = updated;
      }
    }

    if (!user) {
      const [created] = await db
        .insert(users)
        .values({
          uid,
          email: email || `${uid}@outr.ac.in`,
          fullName: decoded.name || email.split('@')[0] || 'OUTR Student',
          role: 'STUDENT',
          isActive: true,
          lastLoginAt: new Date(),
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: { lastLoginAt: new Date(), updatedAt: new Date() },
        })
        .returning();
      user = created;
    }

    // Ensure student record exists for Google Sign-In students
    if (user.role === 'STUDENT') {
      const [existingStudent] = await db
        .select()
        .from(students)
        .where(eq(students.userId, user.id))
        .limit(1);
      if (!existingStudent) {
        const [firstDept] = await db.query.departments.findMany({ limit: 1 });
        const [firstProg] = await db.query.academicPrograms.findMany({ limit: 1 });
        const [firstSem] = await db.query.semesters.findMany({ limit: 1 });
        const [firstSec] = await db.query.sections.findMany({ limit: 1 });
        if (firstDept && firstProg && firstSem && firstSec) {
          const [newSt] = await db
            .insert(students)
            .values({
              userId: user.id,
              registrationNo: `OUTR-${user.id.toString().padStart(6, '0')}`,
              rollNumber: `CSE-G-${user.id.toString().padStart(3, '0')}`,
              departmentId: firstDept.id,
              programId: firstProg.id,
              semesterId: firstSem.id,
              sectionId: firstSec.id,
              batchYear: 2023,
            })
            .returning();
          const allSubs = await db.select().from(subjects);
          for (const sub of allSubs) {
            await db
              .insert(studentEnrollments)
              .values({
                studentId: newSt.id,
                subjectId: sub.id,
                sectionId: firstSec.id,
              })
              .onConflictDoNothing();
          }
        }
      }
    }

    return res.json({
      user: await buildUserResponse(user),
    });
  } catch (error) {
    console.error('Firebase sync failed:', error);
    return res.status(401).json({ error: 'Invalid Firebase session token.' });
  }
});

function resolveAppBaseUrl(req: {
  get: (name: string) => string | undefined;
  protocol: string;
}): string {
  const origin = req.get('origin')?.trim();
  if (origin && /^https?:\/\//i.test(origin)) {
    return origin.replace(/\/+$/, '');
  }
  const forwardedProto = req.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const forwardedHost =
    req.get('x-forwarded-host')?.split(',')[0]?.trim() || req.get('host')?.trim();
  if (forwardedHost) {
    return `${forwardedProto || req.protocol || 'http'}://${forwardedHost}`;
  }
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && envUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

function maskEmailAddress(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  if (local.length <= 2) return `${local[0] || '*'}***@${domain}`;
  return `${local.slice(0, 2)}${'*'.repeat(Math.min(local.length - 2, 5))}@${domain}`;
}

// POST /api/auth/forgot-password
router.post('/forgot-password', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const { email } = req.body as { email?: string };
    const cleanEmail = (email || '').trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      return res
        .status(400)
        .json({ error: 'Please enter a valid registered email address.' });
    }

    const genericMessage =
      'If an account is registered with this email address, a secure password recovery link has been sent.';

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, cleanEmail))
      .limit(1);

    if (!user || !user.isActive) {
      // Do not enumerate accounts; return generic success
      return res.json({ message: genericMessage });
    }

    const rawResetToken = generateSecureToken(24);
    const resetTokenHash = sha256Hex(rawResetToken);
    const expiresMinutes = 15;
    const expiresAt = new Date(Date.now() + expiresMinutes * 60 * 1000);

    await db
      .update(users)
      .set({
        resetTokenHash,
        resetTokenExpiresAt: expiresAt,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));

    const resetPath = `/reset-password?token=${encodeURIComponent(rawResetToken)}`;
    const resetUrl = `${resolveAppBaseUrl(req)}${resetPath}`;

    const emailResult = await sendPasswordResetEmail({
      to: user.email,
      fullName: user.fullName,
      resetUrl,
      expiresMinutes,
    });

    await recordAuditLog({
      actorUserId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'PASSWORD_RESET_REQUESTED',
      entityType: 'USER',
      entityId: user.id,
      metadata: { deliveryMode: emailResult.deliveryMode },
      ipAddress: getClientIp(req),
    });

    const isSandboxPreview =
      process.env.NODE_ENV !== 'production' && emailResult.deliveryMode !== 'smtp';

    return res.json({
      message: genericMessage,
      ...(isSandboxPreview
        ? {
            deliveryMode: emailResult.deliveryMode,
            previewEmailUrl: emailResult.previewEmailUrl,
            previewResetPath: resetPath,
            previewResetUrl: resetUrl,
          }
        : {}),
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    return res.status(500).json({ error: 'Could not process reset request.' });
  }
});

// GET /api/auth/verify-reset-token
router.get('/verify-reset-token', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const rawToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    if (!rawToken) {
      return res
        .status(400)
        .json({ valid: false, error: 'Recovery token is missing.' });
    }

    const tokenHash = sha256Hex(rawToken);
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.resetTokenHash, tokenHash))
      .limit(1);

    if (
      !user ||
      !user.resetTokenExpiresAt ||
      user.resetTokenExpiresAt < new Date()
    ) {
      return res.status(400).json({
        valid: false,
        error: 'This password recovery link is invalid or has expired.',
      });
    }

    return res.json({
      valid: true,
      emailMasked: maskEmailAddress(user.email),
      fullName: user.fullName,
      expiresAt: user.resetTokenExpiresAt,
    });
  } catch (error) {
    console.error('Verify reset token error:', error);
    return res
      .status(500)
      .json({ valid: false, error: 'Unable to verify recovery link.' });
  }
});

// POST /api/auth/reset-password
router.post('/reset-password', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const { email, resetToken, newPassword } = req.body as {
      email?: string;
      resetToken?: string;
      newPassword?: string;
    };

    const cleanToken = (resetToken || '').trim();
    if (!cleanToken || !newPassword || newPassword.length < 6) {
      return res.status(400).json({
        error: 'A valid recovery token and new password (minimum 6 characters) are required.',
      });
    }

    const tokenHash = sha256Hex(cleanToken);
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.resetTokenHash, tokenHash))
      .limit(1);

    if (
      !user ||
      !user.resetTokenExpiresAt ||
      user.resetTokenExpiresAt < new Date() ||
      (email && user.email !== email.trim().toLowerCase())
    ) {
      return res.status(400).json({
        error: 'This password recovery link is invalid or has expired.',
      });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await db
      .update(users)
      .set({
        passwordHash,
        resetTokenHash: null,
        resetTokenExpiresAt: null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));

    await recordAuditLog({
      actorUserId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'PASSWORD_RESET_COMPLETED',
      entityType: 'USER',
      entityId: user.id,
      ipAddress: getClientIp(req),
    });

    return res.json({
      message: 'Your password has been updated successfully. You may now sign in.',
    });
  } catch (error) {
    console.error('Reset password error:', error);
    return res.status(500).json({ error: 'Password reset failed.' });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, req.user!.id))
      .limit(1);
    if (!user) return res.status(404).json({ error: 'User not found' });
    return res.json({ user: await buildUserResponse(user) });
  } catch (error) {
    console.error('Get me error:', error);
    return res.status(500).json({ error: 'Failed to load profile' });
  }
});

// POST /api/auth/refresh
router.post('/refresh', requireAuth, async (req: AuthRequest, res) => {
  try {
    const token = signAccessToken({
      sub: req.user!.uid,
      userId: req.user!.id,
      email: req.user!.email,
      role: req.user!.role,
    });
    return res.json({ token });
  } catch (error) {
    console.error('Token refresh error:', error);
    return res.status(500).json({ error: 'Could not refresh token' });
  }
});

export default router;
