import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  QrCode,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '../../components/AppShell';
import { StatusIndicator } from '../../components/StatusBadge';
import { apiFetch } from '../../lib/api';

interface StudentDashboardData {
  profile: {
    fullName: string;
    email: string;
    registrationNo: string;
    rollNumber: string;
    departmentCode: string;
    departmentName: string;
    programName: string;
    semesterNumber: number;
    sectionId: number;
    sectionName: string;
    batchYear: number;
  };
  faceEnrollment: { id: number; enrolledAt: string } | null;
  overallPct: number;
  totalPresent: number;
  totalHeld: number;
  todayMarkedCount: number;
  activeSessions: Array<{
    id: number;
    subjectId: number;
    sectionId: number;
    sessionCode: string;
    subjectCode: string;
    subjectName: string;
    classroomCode: string;
    classroomName: string;
    expiresAt: string;
    alreadyMarked: boolean;
  }>;
  offeredSubjects: Array<{
    subjectId: number;
    subjectCode: string;
    subjectName: string;
    credits: number;
    isEnrolled: boolean;
    enrolledSectionId: number | null;
    enrolledSectionName: string | null;
    sections: Array<{
      sectionId: number;
      sectionName: string;
      programName: string;
    }>;
  }>;
  subjectBreakdown: Array<{
    subjectId: number;
    subjectCode: string;
    subjectName: string;
    credits: number;
    presentCount: number;
    totalClasses: number;
    percentage: number;
  }>;
  trend: Array<{
    date: string;
    subject: string;
    statusValue: number;
    status: string;
  }>;
  history: Array<{
    sessionId: number;
    sessionCode: string;
    subjectCode: string;
    subjectName: string;
    classroomCode: string;
    startedAt: string;
    status: string;
    faceScore: number | null;
    distanceMeters: number | null;
  }>;
}

export const StudentDashboard: React.FC = () => {
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [enrollingSubjectId, setEnrollingSubjectId] = useState<number | null>(
    null
  );
  const [selectedSectionIds, setSelectedSectionIds] = useState<
    Record<number, number>
  >({});
  const [enrollmentFeedback, setEnrollmentFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    apiFetch<StudentDashboardData>('/api/student/dashboard')
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const enrollInSubject = async (subjectId: number, sectionId: number) => {
    setEnrollingSubjectId(subjectId);
    setEnrollmentFeedback(null);
    try {
      const result = await apiFetch<{ alreadyEnrolled: boolean }>(
        `/api/student/subjects/${subjectId}/enroll`,
        {
          method: 'POST',
          body: JSON.stringify({ sectionId }),
        }
      );
      const refreshedData = await apiFetch<StudentDashboardData>(
        '/api/student/dashboard'
      );
      setData(refreshedData);
      setEnrollmentFeedback({
        type: 'success',
        message: result.alreadyEnrolled
          ? 'You are already enrolled in this class section.'
          : 'Enrollment updated. You can mark attendance when this class is active.',
      });
    } catch (err) {
      setEnrollmentFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Could not enroll in this subject. Please try again.',
      });
    } finally {
      setEnrollingSubjectId(null);
    }
  };

  return (
    <AppShell
      title="Student Attendance Portal"
      subtitle="Real-time multi-factor verification & academic attendance telemetry"
    >
      {loading && (
        <div className="space-y-4">
          <div className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse"
              />
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
          {error}
        </div>
      )}

      {data && (
        <div className="space-y-6">
          {/* Biometric Enrollment Alert */}
          {!data.faceEnrollment && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-bold text-amber-950">
                    Facial Biometric Enrollment Required
                  </h2>
                  <p className="text-xs text-amber-800 mt-0.5">
                    You must enroll your privacy-preserving facial reference descriptor before you can verify attendance for active classes.
                  </p>
                </div>
              </div>
              <Link
                to="/student/profile"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B2545] text-white text-xs font-semibold hover:bg-[#13315C] whitespace-nowrap shrink-0"
              >
                <UserCheck className="w-4 h-4" />
                <span>Enroll Biometrics</span>
              </Link>
            </div>
          )}

          {/* Student Academic Identity Banner */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="text-xs text-slate-500">
                {data.profile.programName} · Semester {data.profile.semesterNumber} · Section {data.profile.sectionName}
              </div>
              <h2 className="font-display text-lg font-bold text-slate-900 mt-0.5">
                {data.profile.fullName}
              </h2>
              <div className="text-xs text-slate-600 mt-1 font-mono tabular-nums">
                Reg No: {data.profile.registrationNo} · Roll: {data.profile.rollNumber} · Batch {data.profile.batchYear}
              </div>
            </div>
            <div className="flex items-center gap-3">
              {data.faceEnrollment ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Biometric Reference Active</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Biometrics Pending</span>
                </span>
              )}
              <Link
                to="/student/verify"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0B2545] text-white text-xs font-semibold hover:bg-[#13315C] whitespace-nowrap"
              >
                <QrCode className="w-4 h-4" />
                <span>Scan Attendance QR</span>
              </Link>
            </div>
          </div>

          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#0B2545]" />
                  Subject Enrollment
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Enroll in subjects from your department and semester before marking attendance.
                </p>
              </div>
              <Link
                to="/student/subjects"
                className="text-xs font-semibold text-[#0B2545] hover:underline whitespace-nowrap"
              >
                View attendance details
              </Link>
            </div>

            {enrollmentFeedback && (
              <div
                role={enrollmentFeedback.type === 'error' ? 'alert' : 'status'}
                className={`mb-4 rounded-lg border px-3 py-2 text-sm ${
                  enrollmentFeedback.type === 'error'
                    ? 'border-rose-200 bg-rose-50 text-rose-800'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                }`}
              >
                {enrollmentFeedback.message}
              </div>
            )}

            {data.offeredSubjects.length === 0 ? (
              <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
                No subjects are configured for your department and semester yet. Please contact your department administrator.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.offeredSubjects.map((subject) => {
                  const defaultSection =
                    subject.sections.find(
                      (section) =>
                        section.sectionId === subject.enrolledSectionId
                    ) ??
                    subject.sections.find(
                      (section) =>
                        section.sectionId === data.profile.sectionId
                    ) ??
                    subject.sections[0];
                  const selectedSectionId =
                    selectedSectionIds[subject.subjectId] ??
                    defaultSection?.sectionId;
                  const selectedSection = subject.sections.find(
                    (section) => section.sectionId === selectedSectionId
                  );
                  const activeSession = data.activeSessions.find(
                    (session) =>
                      session.subjectId === subject.subjectId &&
                      session.sectionId === subject.enrolledSectionId
                  );
                  return (
                    <div
                      key={subject.subjectId}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-xs font-mono text-slate-500">
                          {subject.subjectCode} · {subject.credits} Credits
                        </div>
                        <div className="text-sm font-semibold text-slate-900 mt-0.5">
                          {subject.subjectName}
                        </div>
                        <div className="mt-1 text-xs text-slate-500">
                          {subject.isEnrolled && subject.enrolledSectionName
                            ? `Enrolled: ${subject.enrolledSectionName}`
                            : selectedSection
                              ? `${selectedSection.programName} · Section ${selectedSection.sectionName}`
                              : 'Class section unavailable'}
                        </div>
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        {subject.sections.length > 1 && (
                          <select
                            aria-label={`Class section for ${subject.subjectName}`}
                            value={selectedSectionId ?? ''}
                            onChange={(event) =>
                              setSelectedSectionIds((current) => ({
                                ...current,
                                [subject.subjectId]: Number(event.target.value),
                              }))
                            }
                            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"
                          >
                            {subject.sections.map((section) => (
                              <option
                                key={section.sectionId}
                                value={section.sectionId}
                              >
                                {section.programName} · Section {section.sectionName}
                              </option>
                            ))}
                          </select>
                        )}
                        {subject.isEnrolled &&
                        selectedSectionId === subject.enrolledSectionId ? (
                          activeSession && !activeSession.alreadyMarked ? (
                            <Link
                              to="/student/verify"
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B2545] text-white text-xs font-semibold hover:bg-[#13315C] whitespace-nowrap"
                            >
                              Mark Attendance
                              <ArrowRight className="w-3.5 h-3.5" />
                            </Link>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                              <CheckCircle2 className="w-4 h-4" />
                              {activeSession?.alreadyMarked
                                ? 'Attendance marked'
                                : 'Enrolled'}
                            </span>
                          )
                        ) : (
                          <button
                            type="button"
                            disabled={
                              enrollingSubjectId !== null ||
                              selectedSectionId === undefined
                            }
                            onClick={() =>
                              selectedSectionId !== undefined &&
                              void enrollInSubject(
                                subject.subjectId,
                                selectedSectionId
                              )
                            }
                            className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#0B2545] text-white text-xs font-semibold hover:bg-[#13315C] disabled:opacity-60 disabled:cursor-not-allowed"
                          >
                            {enrollingSubjectId === subject.subjectId
                              ? 'Saving…'
                              : subject.isEnrolled
                                ? 'Switch section'
                                : 'Enroll'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Active Classroom Sessions */}
          {data.activeSessions.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Active Classroom Sessions Right Now
                </h3>
                <span className="text-xs text-slate-500 tabular-nums">
                  {data.activeSessions.length} active
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {data.activeSessions.map((s) => (
                  <div
                    key={s.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {s.subjectCode} · {s.subjectName}
                      </div>
                      <div className="text-xs text-slate-500 font-mono mt-0.5">
                        {s.classroomCode} ({s.classroomName}) · Session {s.sessionCode}
                      </div>
                    </div>
                    {s.alreadyMarked ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Attendance Verified</span>
                      </span>
                    ) : (
                      <Link
                        to="/student/verify"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B2545] text-white text-xs font-semibold hover:bg-[#13315C] whitespace-nowrap"
                      >
                        <span>Verify Now</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4-Column KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">
                Overall Attendance
              </div>
              <div className="font-display text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {data.overallPct}%
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {data.overallPct >= 75 ? 'Meets 75% OUTR threshold' : 'Below 75% threshold'}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">
                Classes Attended
              </div>
              <div className="font-display text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {data.totalPresent} / {data.totalHeld}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Verified sessions
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">
                Today&apos;s Verified Classes
              </div>
              <div className="font-display text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {data.todayMarkedCount}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Multi-factor check-ins
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">
                Enrolled Subjects
              </div>
              <div className="font-display text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {data.subjectBreakdown.length}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Semester {data.profile.semesterNumber} curriculum
              </div>
            </div>
          </div>

          {/* Subject-wise Cards & Attendance Trend */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Subject-wise Standing
                </h3>
                <Link
                  to="/student/subjects"
                  className="text-xs font-semibold text-[#0B2545] hover:underline"
                >
                  View details
                </Link>
              </div>
              <div className="space-y-4">
                {data.subjectBreakdown.map((sub) => (
                  <div key={sub.subjectId} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold text-slate-900 truncate pr-2">
                        {sub.subjectCode} · {sub.subjectName}
                      </span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                        {sub.percentage}%
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          sub.percentage >= 75 ? 'bg-[#0B2545]' : 'bg-rose-600'
                        }`}
                        style={{ width: `${Math.min(100, sub.percentage)}%` }}
                      />
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {sub.presentCount} of {sub.totalClasses} classes attended · {sub.credits} credits
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="font-display text-base font-bold text-slate-900 mb-1">
                Session Attendance Trend
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Chronological presence across recent classroom sessions
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                    />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="statusValue"
                      name="Attendance (%)"
                      stroke="#0B2545"
                      fill="#0B2545"
                      fillOpacity={0.12}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Recent Attendance History */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                Recent Attendance Records
              </h3>
              <Link
                to="/student/history"
                className="text-xs font-semibold text-[#0B2545] hover:underline"
              >
                Full history
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Date</th>
                    <th className="py-3 px-4 font-semibold">Subject</th>
                    <th className="py-3 px-4 font-semibold">Room</th>
                    <th className="py-3 px-4 font-semibold text-right">Face Score</th>
                    <th className="py-3 px-4 font-semibold text-right">Distance</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.history.slice(0, 8).map((row) => (
                    <tr key={row.sessionId} className="hover:bg-slate-50">
                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-600">
                        {new Date(row.startedAt).toLocaleDateString('en-IN')}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{row.subjectCode}</div>
                        <div className="text-xs text-slate-500">{row.subjectName}</div>
                      </td>
                      <td className="py-3 px-4 text-xs font-mono text-slate-600">
                        {row.classroomCode}
                      </td>
                      <td className="py-3 px-4 text-right text-xs font-mono tabular-nums text-slate-700">
                        {row.faceScore != null
                          ? `${(row.faceScore * 100).toFixed(1)}%`
                          : '—'}
                      </td>
                      <td className="py-3 px-4 text-right text-xs font-mono tabular-nums text-slate-700">
                        {row.distanceMeters != null ? `${row.distanceMeters} m` : '—'}
                      </td>
                      <td className="py-3 px-4">
                        <StatusIndicator status={row.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
};
