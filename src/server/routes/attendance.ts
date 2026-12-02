import { Router } from 'express';
import { and, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  attendanceRecords,
  attendanceSessions,
  classrooms,
  faceEnrollments,
  qrTokenClaims,
  qrTokens,
  studentEnrollments,
  students,
  subjects,
  systemSettings,
} from '../../db/schema.ts';
import {
  AuthRequest,
  recordVerificationLog,
  requireAuth,
  requireRole,
} from '../middleware/auth.ts';
import {
  cosineSimilarity,
  euclideanDistance,
  generateLivenessChallenge,
  generateSecureToken,
  haversineDistanceMeters,
} from '../security.ts';

const router = Router();
router.use(requireAuth, requireRole('STUDENT'));

async function getSettingNumber(key: string, fallback: number): Promise<number> {
  const [row] = await db
    .select()
    .from(systemSettings)
    .where(eq(systemSettings.key, key))
    .limit(1);
  if (!row) return fallback;
  const parsed = Number(row.value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

// STEP 1: POST /api/attendance/scan-qr
router.post('/scan-qr', async (req: AuthRequest, res) => {
  try {
    const { rawQrInput } = req.body as { rawQrInput?: string };
    if (!rawQrInput || !rawQrInput.trim()) {
      return res.status(400).json({ error: 'QR token payload is required.' });
    }

    const [student] = await db
      .select()
      .from(students)
      .where(eq(students.userId, req.user!.id))
      .limit(1);
    if (!student) {
      return res.status(404).json({ error: 'Student profile not found.' });
    }

    // Check biometric enrollment prerequisite
    const [faceEnrollment] = await db
      .select({ id: faceEnrollments.id })
      .from(faceEnrollments)
      .where(eq(faceEnrollments.studentId, student.id))
      .limit(1);

    if (!faceEnrollment) {
      await recordVerificationLog({
        studentId: student.id,
        userId: req.user!.id,
        stage: 'QR',
        outcome: 'REJECTED',
        reasonCode: 'FACE_NOT_ENROLLED',
        details: 'Student attempted QR scan without enrolled facial reference.',
        req,
      });
      return res.status(400).json({
        error:
          'Facial biometric reference not enrolled. Complete biometric enrollment in My Profile before marking attendance.',
        reasonCode: 'FACE_NOT_ENROLLED',
      });
    }

    // Parse QR payload (supports JSON payload or direct token string)
    let tokenStr = rawQrInput.trim();
    try {
      const parsed = JSON.parse(tokenStr);
      if (parsed && typeof parsed.tok === 'string') {
        tokenStr = parsed.tok;
      }
    } catch {
      // treat as raw token string
    }

    const [qrRow] = await db
      .select()
      .from(qrTokens)
      .where(eq(qrTokens.token, tokenStr))
      .limit(1);

    if (!qrRow) {
      await recordVerificationLog({
        studentId: student.id,
        userId: req.user!.id,
        stage: 'QR',
        outcome: 'REJECTED',
        reasonCode: 'TOKEN_INVALID',
        details: 'Scanned QR token does not exist.',
        req,
      });
      return res
        .status(400)
        .json({ error: 'Invalid QR code token.', reasonCode: 'TOKEN_INVALID' });
    }

    const now = new Date();
    if (qrRow.isRevoked) {
      await recordVerificationLog({
        sessionId: qrRow.sessionId,
        studentId: student.id,
        userId: req.user!.id,
        stage: 'QR',
        outcome: 'REJECTED',
        reasonCode: 'TOKEN_REVOKED',
        details: 'QR token was revoked when session closed.',
        req,
      });
      return res
        .status(400)
        .json({ error: 'QR token has been revoked.', reasonCode: 'TOKEN_REVOKED' });
    }

    if (qrRow.expiresAt < now) {
      await recordVerificationLog({
        sessionId: qrRow.sessionId,
        studentId: student.id,
        userId: req.user!.id,
        stage: 'QR',
        outcome: 'REJECTED',
        reasonCode: 'TOKEN_EXPIRED',
        details: 'Dynamic QR token expired; ask student to scan refreshed screen QR.',
        req,
      });
      return res.status(400).json({
        error: 'This dynamic QR token has expired. Please scan the latest QR on the classroom screen.',
        reasonCode: 'TOKEN_EXPIRED',
      });
    }

    // Validate Attendance Session
    const [session] = await db
      .select({
        id: attendanceSessions.id,
        sessionCode: attendanceSessions.sessionCode,
        status: attendanceSessions.status,
        subjectId: attendanceSessions.subjectId,
        sectionId: attendanceSessions.sectionId,
        classroomId: attendanceSessions.classroomId,
        geofenceRadiusMeters: attendanceSessions.geofenceRadiusMeters,
        expiresAt: attendanceSessions.expiresAt,
        subjectCode: subjects.code,
        subjectName: subjects.name,
        classroomCode: classrooms.code,
        classroomName: classrooms.name,
        radiusMeters: classrooms.radiusMeters,
      })
      .from(attendanceSessions)
      .innerJoin(subjects, eq(attendanceSessions.subjectId, subjects.id))
      .innerJoin(classrooms, eq(attendanceSessions.classroomId, classrooms.id))
      .where(eq(attendanceSessions.id, qrRow.sessionId))
      .limit(1);

    if (!session || session.status !== 'ACTIVE' || session.expiresAt < now) {
      await recordVerificationLog({
        sessionId: qrRow.sessionId,
        studentId: student.id,
        userId: req.user!.id,
        stage: 'QR',
        outcome: 'REJECTED',
        reasonCode: 'SESSION_CLOSED',
        details: 'Attendance session is no longer active.',
        req,
      });
      return res.status(400).json({
        error: 'This attendance session has ended or is closed.',
        reasonCode: 'SESSION_CLOSED',
      });
    }

    // Enrollment is tied to the selected class section, which may differ from
    // the student's home section.
    const [enrollment] = await db
      .select()
      .from(studentEnrollments)
      .where(
        and(
          eq(studentEnrollments.studentId, student.id),
          eq(studentEnrollments.subjectId, session.subjectId),
          eq(studentEnrollments.sectionId, session.sectionId)
        )
      )
      .limit(1);

    if (!enrollment) {
      await recordVerificationLog({
        sessionId: session.id,
        studentId: student.id,
        userId: req.user!.id,
        stage: 'QR',
        outcome: 'REJECTED',
        reasonCode: 'NOT_ENROLLED',
        details: `Student not enrolled in subject ID ${session.subjectId}`,
        req,
      });
      return res.status(403).json({
        error: 'You are not enrolled in this subject.',
        reasonCode: 'NOT_ENROLLED',
      });
    }

    // Check duplicate attendance
    const [existingAttendance] = await db
      .select()
      .from(attendanceRecords)
      .where(
        and(
          eq(attendanceRecords.sessionId, session.id),
          eq(attendanceRecords.studentId, student.id)
        )
      )
      .limit(1);

    if (
      existingAttendance &&
      (existingAttendance.status === 'PRESENT' ||
        existingAttendance.status === 'MANUAL_PRESENT')
    ) {
      await recordVerificationLog({
        sessionId: session.id,
        studentId: student.id,
        userId: req.user!.id,
        stage: 'QR',
        outcome: 'REJECTED',
        reasonCode: 'DUPLICATE_ATTENDANCE',
        details: 'Attendance already recorded for this session.',
        req,
      });
      return res.status(409).json({
        error: 'Attendance is already marked for this session.',
        reasonCode: 'DUPLICATE_ATTENDANCE',
      });
    }

    // Check one-time token claim (anti-replay)
    const [existingClaim] = await db
      .select()
      .from(qrTokenClaims)
      .where(
        and(
          eq(qrTokenClaims.qrTokenId, qrRow.id),
          eq(qrTokenClaims.studentId, student.id)
        )
      )
      .limit(1);

    if (existingClaim && existingClaim.consumed) {
      await recordVerificationLog({
        sessionId: session.id,
        studentId: student.id,
        userId: req.user!.id,
        stage: 'QR',
        outcome: 'REJECTED',
        reasonCode: 'TOKEN_REUSED',
        details: 'Attempted replay of an already consumed QR token.',
        req,
      });
      return res.status(400).json({
        error: 'This QR token has already been used. Scan a fresh QR code.',
        reasonCode: 'TOKEN_REUSED',
      });
    }

    // Issue or reuse active claim nonce (valid 4 minutes to complete Face -> Liveness -> Geo)
    const claimNonce = generateSecureToken(24);
    const livenessChallenge = generateLivenessChallenge();
    const claimExpires = new Date(
      Math.min(now.getTime() + 4 * 60 * 1000, session.expiresAt.getTime() + 60000)
    );

    if (existingClaim) {
      return res.json({
        claimNonce: existingClaim.claimNonce,
        livenessChallenge: JSON.parse(existingClaim.livenessChallenge),
        session: {
          id: session.id,
          sessionCode: session.sessionCode,
          subjectCode: session.subjectCode,
          subjectName: session.subjectName,
          classroomCode: session.classroomCode,
          classroomName: session.classroomName,
          radiusMeters: session.geofenceRadiusMeters ?? session.radiusMeters,
        },
      });
    }

    await db.insert(qrTokenClaims).values({
      qrTokenId: qrRow.id,
      sessionId: session.id,
      studentId: student.id,
      claimNonce,
      livenessChallenge: JSON.stringify(livenessChallenge),
      qrVerified: true,
      expiresAt: claimExpires,
    });

    await recordVerificationLog({
      sessionId: session.id,
      studentId: student.id,
      userId: req.user!.id,
      stage: 'QR',
      outcome: 'PASS',
      reasonCode: 'OK',
      details: `Dynamic QR token verified for session ${session.sessionCode}`,
      req,
    });

    return res.json({
      claimNonce,
      livenessChallenge,
      session: {
        id: session.id,
        sessionCode: session.sessionCode,
        subjectCode: session.subjectCode,
        subjectName: session.subjectName,
        classroomCode: session.classroomCode,
        classroomName: session.classroomName,
        radiusMeters: session.geofenceRadiusMeters ?? session.radiusMeters,
      },
    });
  } catch (error) {
    console.error('QR scan validation error:', error);
    return res.status(500).json({ error: 'QR verification engine failed.' });
  }
});

// STEP 2: POST /api/attendance/verify-face
router.post('/verify-face', async (req: AuthRequest, res) => {
  try {
    const { claimNonce, descriptor } = req.body as {
      claimNonce?: string;
      descriptor?: number[];
    };

    if (!claimNonce || !Array.isArray(descriptor) || descriptor.length < 32) {
      return res
        .status(400)
        .json({ error: 'Valid claim nonce and facial descriptor are required.' });
    }

    const [student] = await db
      .select()
      .from(students)
      .where(eq(students.userId, req.user!.id))
      .limit(1);
    if (!student) return res.status(404).json({ error: 'Student not found.' });

    const [claim] = await db
      .select()
      .from(qrTokenClaims)
      .where(
        and(
          eq(qrTokenClaims.claimNonce, claimNonce),
          eq(qrTokenClaims.studentId, student.id)
        )
      )
      .limit(1);

    if (!claim || claim.consumed || claim.expiresAt < new Date()) {
      return res.status(400).json({
        error: 'Verification session expired or invalid. Please re-scan the classroom QR.',
        reasonCode: 'CLAIM_EXPIRED',
      });
    }

    const [enrolled] = await db
      .select()
      .from(faceEnrollments)
      .where(eq(faceEnrollments.studentId, student.id))
      .limit(1);

    if (!enrolled) {
      return res.status(400).json({ error: 'No enrolled biometric reference found.' });
    }

    const storedDescriptor: number[] = JSON.parse(enrolled.descriptorJson);
    const similarity = cosineSimilarity(descriptor, storedDescriptor);
    const distance = euclideanDistance(descriptor, storedDescriptor);
    const threshold = await getSettingNumber('face_match_threshold', 0.82);

    const passed = similarity >= threshold;

    await recordVerificationLog({
      sessionId: claim.sessionId,
      studentId: student.id,
      userId: req.user!.id,
      stage: 'FACE',
      outcome: passed ? 'PASS' : 'REJECTED',
      reasonCode: passed ? 'OK' : 'FACE_MISMATCH',
      details: `Cosine similarity=${similarity.toFixed(4)} (threshold ${threshold}), Euclidean=${distance.toFixed(4)}`,
      req,
    });

    if (!passed) {
      return res.status(401).json({
        verified: false,
        similarity: Number(similarity.toFixed(4)),
        threshold,
        reasonCode: 'FACE_MISMATCH',
        error: `Facial verification failed (match score ${(similarity * 100).toFixed(1)}% < required ${(threshold * 100).toFixed(0)}%). Ensure good lighting and face the camera directly.`,
      });
    }

    await db
      .update(qrTokenClaims)
      .set({
        faceVerified: true,
        faceSimilarity: Number(similarity.toFixed(4)),
      })
      .where(eq(qrTokenClaims.id, claim.id));

    return res.json({
      verified: true,
      similarity: Number(similarity.toFixed(4)),
      threshold,
      livenessChallenge: JSON.parse(claim.livenessChallenge),
    });
  } catch (error) {
    console.error('Face verification error:', error);
    return res.status(500).json({ error: 'Facial recognition verification failed.' });
  }
});

// STEP 3: POST /api/attendance/verify-liveness
router.post('/verify-liveness', async (req: AuthRequest, res) => {
  try {
    const {
      claimNonce,
      completedSteps,
      blinkDetected,
    } = req.body as {
      claimNonce?: string;
      completedSteps?: string[];
      blinkDetected?: boolean;
    };

    const [student] = await db
      .select()
      .from(students)
      .where(eq(students.userId, req.user!.id))
      .limit(1);
    if (!student) return res.status(404).json({ error: 'Student not found.' });

    const [claim] = await db
      .select()
      .from(qrTokenClaims)
      .where(
        and(
          eq(qrTokenClaims.claimNonce, claimNonce || ''),
          eq(qrTokenClaims.studentId, student.id)
        )
      )
      .limit(1);

    if (!claim || claim.consumed || claim.expiresAt < new Date()) {
      return res.status(400).json({
        error: 'Verification claim expired. Please restart from QR scan.',
      });
    }

    if (!claim.faceVerified) {
      return res.status(400).json({
        error: 'Facial identity verification must pass before liveness verification.',
      });
    }

    const doneSet = new Set(Array.isArray(completedSteps) ? completedSteps : []);
    const blinkPassed = Boolean(blinkDetected) || doneSet.has('BLINK');

    if (!blinkPassed) {
      const reasonCode = 'LIVENESS_CHALLENGE_INCOMPLETE';
      await recordVerificationLog({
        sessionId: claim.sessionId,
        studentId: student.id,
        userId: req.user!.id,
        stage: 'LIVENESS',
        outcome: 'REJECTED',
        reasonCode,
        details: `Blink=${Boolean(blinkDetected)}, Steps=${JSON.stringify(completedSteps || [])}`,
        req,
      });
      return res.status(401).json({
        verified: false,
        reasonCode,
        error: 'Required eye-blink liveness verification was not completed.',
      });
    }

    const detailsSummary = JSON.stringify({
      requiredChallenges: ['BLINK'],
      blinkDetected: Boolean(blinkDetected),
    });

    await db
      .update(qrTokenClaims)
      .set({
        livenessVerified: true,
        livenessDetails: detailsSummary,
      })
      .where(eq(qrTokenClaims.id, claim.id));

    await recordVerificationLog({
      sessionId: claim.sessionId,
      studentId: student.id,
      userId: req.user!.id,
      stage: 'LIVENESS',
      outcome: 'PASS',
      reasonCode: 'OK',
      details: 'Liveness challenge passed (BLINK)',
      req,
    });

    return res.json({ verified: true });
  } catch (error) {
    console.error('Liveness verification error:', error);
    return res.status(500).json({ error: 'Liveness verification failed.' });
  }
});

// STEP 4: POST /api/attendance/verify-location-and-commit (Haversine Geofencing + Atomic Attendance Commit)
router.post('/verify-location-and-commit', async (req: AuthRequest, res) => {
  try {
    const { claimNonce, latitude, longitude, accuracyMeters } = req.body as {
      claimNonce?: string;
      latitude?: number;
      longitude?: number;
      accuracyMeters?: number;
    };

    if (
      typeof latitude !== 'number' ||
      typeof longitude !== 'number' ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180
    ) {
      return res.status(400).json({
        error: 'Valid GPS latitude and longitude coordinates are required.',
        reasonCode: 'INVALID_COORDINATES',
      });
    }

    const [student] = await db
      .select()
      .from(students)
      .where(eq(students.userId, req.user!.id))
      .limit(1);
    if (!student) return res.status(404).json({ error: 'Student not found.' });

    const [claim] = await db
      .select()
      .from(qrTokenClaims)
      .where(
        and(
          eq(qrTokenClaims.claimNonce, claimNonce || ''),
          eq(qrTokenClaims.studentId, student.id)
        )
      )
      .limit(1);

    if (!claim || claim.consumed || claim.expiresAt < new Date()) {
      return res.status(400).json({
        error: 'Verification claim expired or already consumed.',
        reasonCode: 'CLAIM_EXPIRED',
      });
    }

    if (!claim.qrVerified || !claim.faceVerified || !claim.livenessVerified) {
      return res.status(400).json({
        error: 'All preceding factors (QR, Facial Recognition, Liveness) must pass first.',
        reasonCode: 'INCOMPLETE_FACTORS',
      });
    }

    const [session] = await db
      .select()
      .from(attendanceSessions)
      .where(eq(attendanceSessions.id, claim.sessionId))
      .limit(1);

    if (
      !session ||
      session.status !== 'ACTIVE' ||
      session.expiresAt < new Date()
    ) {
      return res.status(400).json({
        error: 'Attendance session expired before final submission.',
        reasonCode: 'SESSION_EXPIRED',
      });
    }

    const [classroom] = await db
      .select()
      .from(classrooms)
      .where(eq(classrooms.id, session.classroomId))
      .limit(1);
    if (!classroom) {
      return res.status(404).json({ error: 'Classroom geofence configuration missing.' });
    }

    const distanceMeters = haversineDistanceMeters(
      latitude,
      longitude,
      classroom.latitude,
      classroom.longitude
    );

    const effectiveRadiusMeters =
      session.geofenceRadiusMeters ?? classroom.radiusMeters;

    const withinGeofence = distanceMeters <= effectiveRadiusMeters;

    if (!withinGeofence) {
      await recordVerificationLog({
        sessionId: session.id,
        studentId: student.id,
        userId: req.user!.id,
        stage: 'GEOFENCE',
        outcome: 'REJECTED',
        reasonCode: 'OUTSIDE_GEOFENCE',
        details: `Submitted (${latitude.toFixed(5)}, ${longitude.toFixed(5)}), Classroom ${classroom.code} (${classroom.latitude.toFixed(5)}, ${classroom.longitude.toFixed(5)}), Haversine=${distanceMeters.toFixed(1)}m > ${effectiveRadiusMeters}m (accuracy=${accuracyMeters ?? 'n/a'}m)`,
        req,
      });

      return res.status(403).json({
        verified: false,
        distanceMeters: Number(distanceMeters.toFixed(1)),
        allowedRadiusMeters: effectiveRadiusMeters,
        classroomCode: classroom.code,
        reasonCode: 'OUTSIDE_GEOFENCE',
        error: `Geofence check failed: You are ${distanceMeters.toFixed(1)}m away from ${classroom.code} (permitted radius: ${effectiveRadiusMeters}m).`,
      });
    }

    // All 8 mandatory validation conditions passed — commit atomically
    await db
      .update(qrTokenClaims)
      .set({
        geoVerified: true,
        distanceMeters: Number(distanceMeters.toFixed(2)),
        submittedLat: latitude,
        submittedLng: longitude,
        consumed: true,
      })
      .where(eq(qrTokenClaims.id, claim.id));

    const [record] = await db
      .insert(attendanceRecords)
      .values({
        sessionId: session.id,
        studentId: student.id,
        status: 'PRESENT',
        verificationMethod: 'MULTI_FACTOR',
        faceScore: claim.faceSimilarity,
        livenessPassed: true,
        distanceMeters: Number(distanceMeters.toFixed(1)),
        markedAt: new Date(),
      })
      .returning();

    await recordVerificationLog({
      sessionId: session.id,
      studentId: student.id,
      userId: req.user!.id,
      stage: 'FINAL_COMMIT',
      outcome: 'PASS',
      reasonCode: 'OK',
      details: `Attendance committed. Face=${claim.faceSimilarity}, Distance=${distanceMeters.toFixed(1)}m <= ${effectiveRadiusMeters}m`,
      req,
    });

    return res.status(201).json({
      verified: true,
      record,
      distanceMeters: Number(distanceMeters.toFixed(1)),
      allowedRadiusMeters: effectiveRadiusMeters,
      classroomCode: classroom.code,
    });
  } catch (error: unknown) {
    // Handle DB unique violation gracefully
    const errMsg = error instanceof Error ? error.message : '';
    if (errMsg.includes('attendance_session_student_uniq')) {
      return res.status(409).json({
        error: 'Attendance already marked for this session.',
        reasonCode: 'DUPLICATE_ATTENDANCE',
      });
    }
    console.error('Geofence commit error:', error);
    return res.status(500).json({ error: 'Location verification & commit failed.' });
  }
});

export default router;
