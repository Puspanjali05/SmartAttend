import { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { auditLogs, users, verificationLogs } from '../../db/schema.ts';
import { adminAuth } from '../../lib/firebase-admin.ts';
import { verifyAccessToken } from '../security.ts';

export type UserRole = 'ADMIN' | 'TEACHER' | 'STUDENT';

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing bearer token' });
  }

  const token = authHeader.split('Bearer ')[1]?.trim();
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Empty token' });
  }

  try {
    // 1. Try SmartAttend University JWT first
    const jwtPayload = verifyAccessToken(token);
    if (jwtPayload) {
      const [dbUser] = await db
        .select()
        .from(users)
        .where(eq(users.id, jwtPayload.userId))
        .limit(1);

      if (!dbUser || !dbUser.isActive) {
        return res
          .status(401)
          .json({ error: 'Account not found or deactivated' });
      }

      req.user = {
        id: dbUser.id,
        uid: dbUser.uid,
        email: dbUser.email,
        fullName: dbUser.fullName,
        role: dbUser.role as UserRole,
        isActive: dbUser.isActive,
      };
      return next();
    }

    // 2. Fallback: Verify Firebase ID token (Google Sign-In)
    const decodedFirebase = await adminAuth.verifyIdToken(token);
    const email = (decodedFirebase.email || '').toLowerCase();
    const uid = decodedFirebase.uid;

    let [dbUser] = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    if (!dbUser && email) {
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
        dbUser = updated;
      }
    }

    if (!dbUser) {
      const displayName =
        decodedFirebase.name || email.split('@')[0] || 'OUTR User';
      const upserted = await db
        .insert(users)
        .values({
          uid,
          email: email || `${uid}@outr.ac.in`,
          fullName: displayName,
          role: 'STUDENT',
          isActive: true,
          lastLoginAt: new Date(),
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: {
            email: email || `${uid}@outr.ac.in`,
            lastLoginAt: new Date(),
            updatedAt: new Date(),
          },
        })
        .returning();
      dbUser = upserted[0];
    }

    if (!dbUser.isActive) {
      return res.status(403).json({ error: 'Account is deactivated' });
    }

    req.user = {
      id: dbUser.id,
      uid: dbUser.uid,
      email: dbUser.email,
      fullName: dbUser.fullName,
      role: dbUser.role as UserRole,
      isActive: dbUser.isActive,
    };
    return next();
  } catch (error) {
    console.error('Authentication verification failed:', error);
    return res
      .status(401)
      .json({ error: 'Unauthorized: Invalid or expired token' });
  }
};

export const requireRole = (...allowedRoles: UserRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Forbidden: Requires ${allowedRoles.join(' or ')} privileges`,
      });
    }
    return next();
  };
};

export function getClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string') return xff.split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

export async function recordAuditLog(params: {
  actorUserId?: number | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}) {
  try {
    await db.insert(auditLogs).values({
      actorUserId: params.actorUserId ?? null,
      actorEmail: params.actorEmail ?? null,
      actorRole: params.actorRole ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId != null ? String(params.entityId) : null,
      metadata: params.metadata ? JSON.stringify(params.metadata) : null,
      ipAddress: params.ipAddress ?? null,
    });
  } catch (error) {
    console.error('Audit log insert failed:', error);
  }
}

export async function recordVerificationLog(params: {
  sessionId?: number | null;
  studentId?: number | null;
  userId?: number | null;
  stage: 'QR' | 'FACE' | 'LIVENESS' | 'GEOFENCE' | 'FINAL_COMMIT';
  outcome: 'PASS' | 'REJECTED';
  reasonCode: string;
  details?: string;
  req?: Request;
}) {
  try {
    await db.insert(verificationLogs).values({
      sessionId: params.sessionId ?? null,
      studentId: params.studentId ?? null,
      userId: params.userId ?? null,
      stage: params.stage,
      outcome: params.outcome,
      reasonCode: params.reasonCode,
      details: params.details ?? null,
      ipAddress: params.req ? getClientIp(params.req) : null,
      userAgent: params.req
        ? String(params.req.headers['user-agent'] || '').slice(0, 240)
        : null,
    });
  } catch (error) {
    console.error('Verification log insert failed:', error);
  }
}
