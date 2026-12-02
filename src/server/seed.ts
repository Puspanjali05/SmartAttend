import bcrypt from 'bcryptjs';
import { count, eq, isNull } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  OUTR_COURSES,
  OUTR_DEGREES,
  OUTR_SCHOOLS,
  OUTR_SEMESTERS,
} from '../config/academicCatalog.ts';
import {
  academicPrograms,
  attendanceRecords,
  attendanceSessions,
  auditLogs,
  classrooms,
  courses,
  degrees,
  departments,
  schools,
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
} from '../db/schema.ts';

let seedPromise: Promise<void> | null = null;
let seededConfirmed = false;

export async function ensureAcademicCatalogSeeded(): Promise<void> {
  const [[{ value: schoolCount }], [{ value: degreeCount }], [{ value: courseCount }], [{ value: semCount }]] =
    await Promise.all([
      db.select({ value: count() }).from(schools),
      db.select({ value: count() }).from(degrees),
      db.select({ value: count() }).from(courses),
      db.select({ value: count() }).from(semesters),
    ]);

  if (
    Number(schoolCount) >= OUTR_SCHOOLS.length &&
    Number(degreeCount) >= OUTR_DEGREES.length &&
    Number(courseCount) >= OUTR_COURSES.length &&
    Number(semCount) >= OUTR_SEMESTERS.length
  ) {
    return;
  }

  const existingDepts = await db.select().from(departments);
  const deptByCode = new Map(existingDepts.map((d) => [d.code, d.id]));
  const fallbackDeptId = existingDepts[0]?.id ?? null;

  // Ensure all 10 semesters (1st Semester .. 10th Semester) exist cleanly
  const existingSemesters = await db.select().from(semesters);
  const semByNumber = new Map(existingSemesters.map((s) => [s.number, s]));
  const missingSemesters = OUTR_SEMESTERS.filter((s) => !semByNumber.has(s.number));
  if (missingSemesters.length > 0) {
    await db.insert(semesters).values(
      missingSemesters.map((s) => ({
        number: s.number,
        name: s.name,
        academicYear: s.academicYear,
        isActive: true,
      }))
    );
  }
  for (const semItem of OUTR_SEMESTERS) {
    const existing = semByNumber.get(semItem.number);
    if (existing && existing.name !== semItem.name) {
      await db
        .update(semesters)
        .set({ name: semItem.name })
        .where(eq(semesters.id, existing.id));
    }
  }

  // Bulk insert all 8 Schools / Departments
  await db
    .insert(schools)
    .values(
      OUTR_SCHOOLS.map((sch) => ({
        code: sch.code,
        name: sch.name,
        departmentId: deptByCode.get(sch.departmentCode) ?? fallbackDeptId,
        sortOrder: sch.sortOrder,
      }))
    )
    .onConflictDoNothing();

  // Bulk insert all 14 Degree / Programme Types
  await db
    .insert(degrees)
    .values(
      OUTR_DEGREES.map((deg) => ({
        code: deg.code,
        name: deg.name,
        maxSemesters: deg.maxSemesters,
        sortOrder: deg.sortOrder,
      }))
    )
    .onConflictDoNothing();

  const [allSchools, allDegrees] = await Promise.all([
    db.select().from(schools),
    db.select().from(degrees),
  ]);
  const schoolByCode = new Map(allSchools.map((s) => [s.code, s.id]));
  const degreeByCode = new Map(allDegrees.map((d) => [d.code, d.id]));

  // Bulk insert all Courses / Branches under their School + Degree
  const courseValues = OUTR_COURSES.map((c) => {
    const schoolId = schoolByCode.get(c.schoolCode);
    const degreeId = degreeByCode.get(c.degreeCode);
    if (!schoolId || !degreeId) return null;
    return {
      code: c.code,
      name: c.name,
      schoolId,
      degreeId,
      maxSemesters: c.maxSemesters,
    };
  }).filter((v): v is NonNullable<typeof v> => v !== null);

  if (courseValues.length > 0) {
    await db.insert(courses).values(courseValues).onConflictDoNothing();
  }

  // Backfill any pre-existing students missing schoolId/degreeId/courseId
  const scsId = schoolByCode.get('SCS');
  const btechId = degreeByCode.get('BTECH');
  const [cseCourse] = await db
    .select()
    .from(courses)
    .where(eq(courses.code, 'SCS_BTECH_CSE'))
    .limit(1);

  if (scsId && btechId && cseCourse) {
    await db
      .update(students)
      .set({
        schoolId: scsId,
        degreeId: btechId,
        courseId: cseCourse.id,
      })
      .where(isNull(students.schoolId));
  }
}

export async function ensureDatabaseSeeded(): Promise<void> {
  if (seededConfirmed) return;
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      const [{ value: deptCount }] = await db
        .select({ value: count() })
        .from(departments);
      if (Number(deptCount) > 0) {
        await ensureAcademicCatalogSeeded();
        seededConfirmed = true;
        return;
      }

      const defaultPasswordHash = await bcrypt.hash('Outr@2026', 10);

      // 1. Departments
      const insertedDepts = await db
        .insert(departments)
        .values([
          {
            code: 'CSE',
            name: 'Computer Science and Engineering',
            hodName: 'Prof. S. K. Dash',
          },
          {
            code: 'IT',
            name: 'Information Technology',
            hodName: 'Prof. R. K. Mohanty',
          },
          {
            code: 'ECE',
            name: 'Electronics and Communication Engineering',
            hodName: 'Prof. A. Patnaik',
          },
          {
            code: 'EE',
            name: 'Electrical Engineering',
            hodName: 'Prof. B. Panda',
          },
        ])
        .returning();

      const cseDept = insertedDepts[0];
      const itDept = insertedDepts[1];

      // 2. Academic Programs
      const insertedPrograms = await db
        .insert(academicPrograms)
        .values([
          {
            code: 'BTECH-CSE',
            name: 'B.Tech in Computer Science & Engineering',
            departmentId: cseDept.id,
            durationYears: 4,
          },
          {
            code: 'BTECH-IT',
            name: 'B.Tech in Information Technology',
            departmentId: itDept.id,
            durationYears: 4,
          },
          {
            code: 'MTECH-CS',
            name: 'M.Tech in Computer Science & Information Security',
            departmentId: cseDept.id,
            durationYears: 2,
          },
        ])
        .returning();

      const btechCse = insertedPrograms[0];
      const btechIt = insertedPrograms[1];

      // 3. Semesters
      const insertedSems = await db
        .insert(semesters)
        .values([
          {
            number: 5,
            name: 'Semester 5',
            academicYear: '2026-27',
            isActive: true,
          },
          {
            number: 7,
            name: 'Semester 7',
            academicYear: '2026-27',
            isActive: true,
          },
        ])
        .returning();

      const sem5 = insertedSems[0];

      // 4. Sections
      const insertedSections = await db
        .insert(sections)
        .values([
          { name: 'A', programId: btechCse.id, semesterId: sem5.id },
          { name: 'B', programId: btechCse.id, semesterId: sem5.id },
          { name: 'A', programId: btechIt.id, semesterId: sem5.id },
        ])
        .returning();

      const cseSecA = insertedSections[0];

      // 5. Classrooms (OUTR Ghatikia Campus, Bhubaneswar)
      const insertedRooms = await db
        .insert(classrooms)
        .values([
          {
            code: 'AB-304',
            name: 'Academic Block B · Room 304',
            building: 'Academic Block B',
            floor: '3rd Floor',
            latitude: 20.27585,
            longitude: 85.77642,
            radiusMeters: 60,
            capacity: 72,
          },
          {
            code: 'LH-102',
            name: 'Lecture Hall Complex · Hall 102',
            building: 'Lecture Hall Complex',
            floor: '1st Floor',
            latitude: 20.2762,
            longitude: 85.77595,
            radiusMeters: 75,
            capacity: 120,
          },
          {
            code: 'CSE-LAB1',
            name: 'Cyber Security & Networks Lab',
            building: 'CSE Department Block',
            floor: '2nd Floor',
            latitude: 20.2756,
            longitude: 85.7768,
            radiusMeters: 50,
            capacity: 45,
          },
          {
            code: 'SB-201',
            name: 'Seminar Block · Room 201',
            building: 'Central Seminar Block',
            floor: '2nd Floor',
            latitude: 20.27645,
            longitude: 85.7771,
            radiusMeters: 65,
            capacity: 80,
          },
        ])
        .returning();

      const roomAB304 = insertedRooms[0];
      const roomLH102 = insertedRooms[1];
      const roomLab1 = insertedRooms[2];

      // 6. Users (Admin, Teachers, Students)
      const [adminUser] = await db
        .insert(users)
        .values({
          uid: 'cred_admin_outr',
          email: 'admin@outr.ac.in',
          fullName: 'Dr. Jibitesh Mishra',
          passwordHash: defaultPasswordHash,
          role: 'ADMIN',
          isActive: true,
        })
        .returning();

      const teacherUsers = await db
        .insert(users)
        .values([
          {
            uid: 'cred_teacher_1',
            email: 'faculty.cse@outr.ac.in',
            fullName: 'Prof. Subhashree Pattnaik',
            passwordHash: defaultPasswordHash,
            role: 'TEACHER',
            isActive: true,
          },
          {
            uid: 'cred_teacher_2',
            email: 'faculty.sec@outr.ac.in',
            fullName: 'Dr. Debasis Swain',
            passwordHash: defaultPasswordHash,
            role: 'TEACHER',
            isActive: true,
          },
        ])
        .returning();

      const insertedTeachers = await db
        .insert(teachers)
        .values([
          {
            userId: teacherUsers[0].id,
            employeeId: 'OUTR-CSE-104',
            designation: 'Associate Professor',
            departmentId: cseDept.id,
            phone: '+91 94370 11204',
            officeRoom: 'AB-312',
          },
          {
            userId: teacherUsers[1].id,
            employeeId: 'OUTR-CSE-118',
            designation: 'Assistant Professor',
            departmentId: cseDept.id,
            phone: '+91 94370 11218',
            officeRoom: 'CSE-205',
          },
        ])
        .returning();

      const studentSeedProfiles = [
        {
          uid: 'cred_student_1',
          email: '2301105042@outr.ac.in',
          fullName: 'Puspanjali Behera',
          regNo: '2301105042',
          rollNo: 'CSE-23-042',
          phone: '+91 98610 42001',
        },
        {
          uid: 'cred_student_2',
          email: '2301105019@outr.ac.in',
          fullName: 'Ananya Mohapatra',
          regNo: '2301105019',
          rollNo: 'CSE-23-019',
          phone: '+91 98610 42002',
        },
        {
          uid: 'cred_student_3',
          email: '2301105027@outr.ac.in',
          fullName: 'Soumya Ranjan Sahoo',
          regNo: '2301105027',
          rollNo: 'CSE-23-027',
          phone: '+91 98610 42003',
        },
        {
          uid: 'cred_student_4',
          email: '2301105034@outr.ac.in',
          fullName: 'Ritwik Mishra',
          regNo: '2301105034',
          rollNo: 'CSE-23-034',
          phone: '+91 98610 42004',
        },
        {
          uid: 'cred_student_5',
          email: '2301105051@outr.ac.in',
          fullName: 'Ipsita Nayak',
          regNo: '2301105051',
          rollNo: 'CSE-23-051',
          phone: '+91 98610 42005',
        },
        {
          uid: 'cred_student_6',
          email: '2301105063@outr.ac.in',
          fullName: 'Subham Jena',
          regNo: '2301105063',
          rollNo: 'CSE-23-063',
          phone: '+91 98610 42006',
        },
      ];

      const insertedStudentUsers = await db
        .insert(users)
        .values(
          studentSeedProfiles.map((s) => ({
            uid: s.uid,
            email: s.email,
            fullName: s.fullName,
            passwordHash: defaultPasswordHash,
            role: 'STUDENT',
            isActive: true,
          }))
        )
        .returning();

      const insertedStudents = await db
        .insert(students)
        .values(
          insertedStudentUsers.map((u, idx) => ({
            userId: u.id,
            registrationNo: studentSeedProfiles[idx].regNo,
            rollNumber: studentSeedProfiles[idx].rollNo,
            departmentId: cseDept.id,
            programId: btechCse.id,
            semesterId: sem5.id,
            sectionId: cseSecA.id,
            phone: studentSeedProfiles[idx].phone,
            batchYear: 2023,
          }))
        )
        .returning();

      // 7. Subjects
      const insertedSubjects = await db
        .insert(subjects)
        .values([
          {
            code: 'PCS5J001',
            name: 'Web Technology & Full-Stack Architecture',
            credits: 4,
            departmentId: cseDept.id,
            semesterId: sem5.id,
          },
          {
            code: 'PCS5J002',
            name: 'Network Security & Applied Cryptography',
            credits: 4,
            departmentId: cseDept.id,
            semesterId: sem5.id,
          },
          {
            code: 'PCS5J003',
            name: 'Operating Systems & Kernel Design',
            credits: 4,
            departmentId: cseDept.id,
            semesterId: sem5.id,
          },
          {
            code: 'PCS5J004',
            name: 'Database Management Systems',
            credits: 3,
            departmentId: cseDept.id,
            semesterId: sem5.id,
          },
        ])
        .returning();

      // 8. TeacherSubjects
      await db.insert(teacherSubjects).values([
        {
          teacherId: insertedTeachers[0].id,
          subjectId: insertedSubjects[0].id,
          sectionId: cseSecA.id,
          defaultClassroomId: roomAB304.id,
          scheduleSlot: 'Mon / Wed / Fri · 09:30 AM',
        },
        {
          teacherId: insertedTeachers[0].id,
          subjectId: insertedSubjects[3].id,
          sectionId: cseSecA.id,
          defaultClassroomId: roomLH102.id,
          scheduleSlot: 'Tue / Thu · 11:15 AM',
        },
        {
          teacherId: insertedTeachers[1].id,
          subjectId: insertedSubjects[1].id,
          sectionId: cseSecA.id,
          defaultClassroomId: roomLab1.id,
          scheduleSlot: 'Mon / Thu · 02:15 PM',
        },
        {
          teacherId: insertedTeachers[1].id,
          subjectId: insertedSubjects[2].id,
          sectionId: cseSecA.id,
          defaultClassroomId: roomAB304.id,
          scheduleSlot: 'Tue / Fri · 10:30 AM',
        },
      ]);

      // 9. StudentEnrollments
      const enrollmentRows: Array<{
        studentId: number;
        subjectId: number;
        sectionId: number;
      }> = [];
      for (const st of insertedStudents) {
        for (const sub of insertedSubjects) {
          enrollmentRows.push({
            studentId: st.id,
            subjectId: sub.id,
            sectionId: cseSecA.id,
          });
        }
      }
      await db.insert(studentEnrollments).values(enrollmentRows);

      // 10. Historical Attendance Sessions & Records (last 10 days)
      const now = new Date();
      const sessionDefs = [
        { daysAgo: 12, subIdx: 0, teacherIdx: 0, room: roomAB304, presentCount: 6 },
        { daysAgo: 10, subIdx: 1, teacherIdx: 1, room: roomLab1, presentCount: 5 },
        { daysAgo: 8, subIdx: 2, teacherIdx: 1, room: roomAB304, presentCount: 5 },
        { daysAgo: 7, subIdx: 3, teacherIdx: 0, room: roomLH102, presentCount: 6 },
        { daysAgo: 5, subIdx: 0, teacherIdx: 0, room: roomAB304, presentCount: 5 },
        { daysAgo: 4, subIdx: 1, teacherIdx: 1, room: roomLab1, presentCount: 6 },
        { daysAgo: 2, subIdx: 2, teacherIdx: 1, room: roomAB304, presentCount: 4 },
        { daysAgo: 1, subIdx: 3, teacherIdx: 0, room: roomLH102, presentCount: 5 },
      ];

      for (let i = 0; i < sessionDefs.length; i++) {
        const def = sessionDefs[i];
        const startedAt = new Date(
          now.getTime() - def.daysAgo * 24 * 60 * 60 * 1000
        );
        startedAt.setHours(10, 0, 0, 0);
        const expiresAt = new Date(startedAt.getTime() + 10 * 60 * 1000);
        const closedAt = new Date(startedAt.getTime() + 10 * 60 * 1000);

        const [sess] = await db
          .insert(attendanceSessions)
          .values({
            sessionCode: `SES-OUTR-${1001 + i}`,
            teacherId: insertedTeachers[def.teacherIdx].id,
            subjectId: insertedSubjects[def.subIdx].id,
            sectionId: cseSecA.id,
            classroomId: def.room.id,
            status: 'CLOSED',
            durationMinutes: 10,
            qrRotationSeconds: 20,
            startedAt,
            expiresAt,
            closedAt,
          })
          .returning();

        for (let sIdx = 0; sIdx < insertedStudents.length; sIdx++) {
          const st = insertedStudents[sIdx];
          if (sIdx < def.presentCount) {
            await db.insert(attendanceRecords).values({
              sessionId: sess.id,
              studentId: st.id,
              status: 'PRESENT',
              verificationMethod: 'MULTI_FACTOR',
              faceScore: Number((0.91 + (sIdx % 5) * 0.015).toFixed(3)),
              livenessPassed: true,
              distanceMeters: Number((8.5 + sIdx * 4.2).toFixed(1)),
              markedAt: new Date(startedAt.getTime() + (sIdx + 1) * 45000),
            });
          } else {
            await db.insert(attendanceRecords).values({
              sessionId: sess.id,
              studentId: st.id,
              status: 'ABSENT',
              verificationMethod: 'MULTI_FACTOR',
              livenessPassed: false,
              markedAt: closedAt,
            });
          }
        }

        // Seed realistic verification logs (including proxy rejection telemetry)
        await db.insert(verificationLogs).values([
          {
            sessionId: sess.id,
            studentId: insertedStudents[0].id,
            userId: insertedStudentUsers[0].id,
            stage: 'FINAL_COMMIT',
            outcome: 'PASS',
            reasonCode: 'OK',
            details: 'All 4 factors verified (QR, Face 0.94, Liveness, Geofence 11.4m)',
            ipAddress: '10.24.18.42',
            createdAt: new Date(startedAt.getTime() + 50000),
          },
          ...(i % 2 === 0
            ? [
                {
                  sessionId: sess.id,
                  studentId: insertedStudents[5].id,
                  userId: insertedStudentUsers[5].id,
                  stage: 'GEOFENCE',
                  outcome: 'REJECTED',
                  reasonCode: 'OUTSIDE_GEOFENCE',
                  details: `Distance 284.6m exceeds classroom radius ${def.room.radiusMeters}m`,
                  ipAddress: '103.88.14.91',
                  createdAt: new Date(startedAt.getTime() + 180000),
                },
              ]
            : [
                {
                  sessionId: sess.id,
                  studentId: insertedStudents[4].id,
                  userId: insertedStudentUsers[4].id,
                  stage: 'LIVENESS',
                  outcome: 'REJECTED',
                  reasonCode: 'STATIC_SPOOF_SUSPECTED',
                  details: 'Inter-frame pixel variance below live motion threshold',
                  ipAddress: '10.24.19.104',
                  createdAt: new Date(startedAt.getTime() + 220000),
                },
              ]),
        ]);
      }

      // 11. Audit Logs & System Settings
      await db.insert(auditLogs).values([
        {
          actorUserId: adminUser.id,
          actorEmail: adminUser.email,
          actorRole: 'ADMIN',
          action: 'SYSTEM_INITIALIZED',
          entityType: 'SYSTEM',
          entityId: 'OUTR-SMARTATTEND',
          metadata: JSON.stringify({
            campus: 'Ghatikia, Bhubaneswar',
            departments: 4,
            classrooms: 4,
          }),
        },
        {
          actorUserId: teacherUsers[0].id,
          actorEmail: teacherUsers[0].email,
          actorRole: 'TEACHER',
          action: 'SESSION_CLOSED',
          entityType: 'ATTENDANCE_SESSION',
          entityId: 'SES-OUTR-1008',
          metadata: JSON.stringify({ subject: 'PCS5J004', attended: 5, total: 6 }),
        },
      ]);

      await db.insert(systemSettings).values([
        { key: 'institution_name', value: 'Odisha University of Technology and Research, Bhubaneswar' },
        { key: 'face_match_threshold', value: '0.82' },
        { key: 'default_geofence_radius', value: '60' },
        { key: 'qr_rotation_seconds', value: '20' },
        { key: 'biometric_retention_days', value: '365' },
      ]);

      await ensureAcademicCatalogSeeded();
      seededConfirmed = true;
    } catch (error) {
      seedPromise = null;
      console.error('Database seeding failed:', error);
      throw error;
    }
  })();

  return seedPromise;
}
