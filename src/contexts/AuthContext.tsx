import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiFetch, getAuthToken, setAuthToken } from '../lib/api';

export type UserRole = 'ADMIN' | 'TEACHER' | 'STUDENT';

export interface AuthUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  faceEnrolled?: boolean;
  studentProfile?: {
    id: number;
    registrationNo: string;
    rollNumber: string;
    departmentId: number;
    programId: number;
    schoolId?: number | null;
    degreeId?: number | null;
    courseId?: number | null;
    semesterId: number;
    sectionId: number;
    schoolName?: string | null;
    degreeName?: string | null;
    courseName?: string | null;
    semesterName?: string | null;
    phone?: string;
    batchYear: number;
  } | null;
  teacherProfile?: {
    id: number;
    employeeId: string;
    designation: string;
    departmentId: number;
    phone?: string;
    officeRoom?: string;
  } | null;
}

export interface SchoolOption {
  id: number;
  code: string;
  name: string;
  departmentId: number | null;
  sortOrder: number;
}

export interface DegreeOption {
  id: number;
  code: string;
  name: string;
  maxSemesters: number;
  sortOrder: number;
}

export interface CourseOption {
  id: number;
  code: string;
  name: string;
  schoolId: number;
  degreeId: number;
  maxSemesters: number;
}

export interface SemesterOption {
  id: number;
  number: number;
  name: string;
  academicYear: string;
}

export interface PublicMetadata {
  schools: SchoolOption[];
  degrees: DegreeOption[];
  courses: CourseOption[];
  departments: Array<{ id: number; code: string; name: string; hodName?: string }>;
  programs: Array<{ id: number; code: string; name: string; departmentId: number }>;
  semesters: SemesterOption[];
  sections: Array<{ id: number; name: string; programId: number; semesterId: number }>;
  customLogoUrl: string | null;
  institutionName: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  metadata: PublicMetadata | null;
  metadataLoading: boolean;
  metadataError: string | null;
  loginWithCredentials: (
    identifier: string,
    password: string,
    expectedRole?: UserRole
  ) => Promise<AuthUser>;
  registerStudent: (payload: Record<string, unknown>) => Promise<AuthUser>;
  registerFaculty: (payload: Record<string, unknown>) => Promise<AuthUser>;
  loginWithGoogle: () => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshMetadata: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [metadata, setMetadata] = useState<PublicMetadata | null>(null);
  const [metadataLoading, setMetadataLoading] = useState(true);
  const [metadataError, setMetadataError] = useState<string | null>(null);

  const applyFavicon = useCallback((logoUrl: string | null) => {
    if (!logoUrl) return;
    const link = document.getElementById('outr-favicon') as HTMLLinkElement | null;
    if (link) {
      link.href = logoUrl;
    }
  }, []);

  const refreshMetadata = useCallback(async () => {
    setMetadataLoading(true);
    setMetadataError(null);
    try {
      const data = await apiFetch<PublicMetadata>('/api/public/metadata');
      setMetadata(data);
      applyFavicon(data.customLogoUrl);
    } catch (err) {
      console.error('Failed to load public metadata:', err);
      setMetadataError(
        err instanceof Error
          ? err.message
          : 'University registration options could not be loaded.'
      );
    } finally {
      setMetadataLoading(false);
    }
  }, [applyFavicon]);

  const refreshProfile = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setUser(null);
      return;
    }
    try {
      const res = await apiFetch<{ user: AuthUser }>('/api/auth/me');
      setUser(res.user);
    } catch {
      setAuthToken(null);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      await refreshMetadata();
      const token = getAuthToken();
      if (token) {
        try {
          const res = await apiFetch<{ user: AuthUser }>('/api/auth/me');
          if (mounted) setUser(res.user);
        } catch {
          setAuthToken(null);
          if (mounted) setUser(null);
        }
      }
      if (mounted) setLoading(false);
    })();
    return () => {
      mounted = false;
    };
  }, [refreshMetadata]);

  const loginWithCredentials = async (
    identifier: string,
    password: string,
    expectedRole?: UserRole
  ) => {
    const res = await apiFetch<{ token: string; user: AuthUser }>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ identifier, password, expectedRole }),
      }
    );
    setAuthToken(res.token);
    setUser(res.user);
    return res.user;
  };

  const registerStudent = async (payload: Record<string, unknown>) => {
    const res = await apiFetch<{ token: string; user: AuthUser }>(
      '/api/auth/register',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    setAuthToken(res.token);
    setUser(res.user);
    return res.user;
  };

  const registerFaculty = async (payload: Record<string, unknown>) => {
    const res = await apiFetch<{ token: string; user: AuthUser }>(
      '/api/auth/register-faculty',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    setAuthToken(res.token);
    setUser(res.user);
    return res.user;
  };

  const loginWithGoogle = async () => {
    const cred = await signInWithPopup(auth, googleAuthProvider);
    const idToken = await cred.user.getIdToken();
    setAuthToken(idToken);
    const res = await apiFetch<{ user: AuthUser }>('/api/auth/firebase-sync', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    setAuthToken(null);
    setUser(null);
    try {
      await signOut(auth);
    } catch {
      // ignore if not firebase signed in
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        metadata,
        metadataLoading,
        metadataError,
        loginWithCredentials,
        registerStudent,
        registerFaculty,
        loginWithGoogle,
        logout,
        refreshProfile,
        refreshMetadata,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
