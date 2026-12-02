import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, QrCode, Radio } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '../../components/AppShell';
import { OutrLogo } from '../../components/OutrLogo';
import { StatusIndicator } from '../../components/StatusBadge';
import { useAuth } from '../../contexts/AuthContext';
import { apiFetch } from '../../lib/api';

interface TeacherDashboardData {
  teacher: {
    employeeId: string;
    designation: string;
    officeRoom?: string;
  };
  assignments: Array<{
    id: number;
    subjectId: number;
    subjectCode: string;
    subjectName: string;
    sectionName: string;
    classroomCode: string;
    scheduleSlot: string;
  }>;
  uniqueStudentCount: number;
  activeSessions: Array<{
    id: number;
    sessionCode: string;
    subjectCode: string;
    subjectName: string;
    classroomCode: string;
    expiresAt: string;
  }>;
  subjectStats: Array<{
    subjectCode: string;
    subjectName: string;
    sessionsHeld: number;
    attendanceRate: number;
  }>;
  recentRecords: Array<{
    id: number;
    status: string;
    faceScore: number | null;
    distanceMeters: number | null;
    markedAt: string;
    studentName: string;
    registrationNo: string;
    subjectCode: string;
  }>;
}

export const TeacherDashboard: React.FC = () => {
  const { user } = useAuth();
  const [data, setData] = useState<TeacherDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<TeacherDashboardData>('/api/teacher/dashboard')
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  const avgRate =
    data && data.subjectStats.length > 0
      ? Math.round(
          data.subjectStats.reduce((a, s) => a + s.attendanceRate, 0) /
            data.subjectStats.length
        )
      : 0;

  return (
    <AppShell
      title="Faculty Attendance Console"
      subtitle="Manage assigned OUTR courses, live QR sessions, and student verification"
    >
      {loading && (
        <div className="h-44 bg-white border border-slate-200 rounded-xl animate-pulse" />
      )}

      {data && (
        <div className="space-y-6">
          {/* Faculty Header */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <OutrLogo size="md" />
              <div>
                <div className="text-xs text-slate-500">
                  {data.teacher?.designation || 'Faculty'} · ID: {data.teacher?.employeeId} · Room {data.teacher?.officeRoom || 'OUTR Campus'}
                </div>
                <h2 className="font-display text-lg font-bold text-slate-900 mt-0.5">
                  {user?.fullName}
                </h2>
              </div>
            </div>
            <Link
              to="/teacher/start-session"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0B2545] text-white text-xs sm:text-sm font-semibold hover:bg-[#13315C] whitespace-nowrap"
            >
              <QrCode className="w-4 h-4" />
              <span>Start Attendance Session</span>
            </Link>
          </div>

          {/* Active Sessions Banner */}
          {data.activeSessions.length > 0 && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-900 mb-3">
                <Radio className="w-4 h-4 text-emerald-700" />
                <span>Live Active Sessions ({data.activeSessions.length})</span>
              </div>
              <div className="space-y-2.5">
                {data.activeSessions.map((s) => (
                  <div
                    key={s.id}
                    className="bg-white border border-emerald-200 rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {s.subjectCode} · {s.subjectName}
                      </div>
                      <div className="text-xs text-slate-500 font-mono">
                        {s.sessionCode} · Room {s.classroomCode} · Expires{' '}
                        {new Date(s.expiresAt).toLocaleTimeString('en-IN')}
                      </div>
                    </div>
                    <Link
                      to={`/teacher/session/${s.id}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B2545] text-white text-xs font-semibold hover:bg-[#13315C] whitespace-nowrap"
                    >
                      <span>Open Live QR & Monitor</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4-Column KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs text-slate-500 font-medium">Assigned Subjects</div>
              <div className="font-display text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {data.assignments.length}
              </div>
              <div className="text-xs text-slate-500 mt-1">Active semester</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs text-slate-500 font-medium">Enrolled Students</div>
              <div className="font-display text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {data.uniqueStudentCount}
              </div>
              <div className="text-xs text-slate-500 mt-1">Across your classes</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs text-slate-500 font-medium">Active Sessions</div>
              <div className="font-display text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {data.activeSessions.length}
              </div>
              <div className="text-xs text-slate-500 mt-1">Collecting check-ins</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs text-slate-500 font-medium">Average Attendance</div>
              <div className="font-display text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {avgRate}%
              </div>
              <div className="text-xs text-slate-500 mt-1">Across held sessions</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Subject Attendance Chart */}
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="font-display text-base font-bold text-slate-900 mb-1">
                Subject-wise Attendance Rate
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Average verified presence across assigned courses
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.subjectStats}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="subjectCode"
                      tick={{ fontSize: 11, fill: '#475569' }}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fontSize: 11, fill: '#475569' }}
                    />
                    <Tooltip />
                    <Bar
                      dataKey="attendanceRate"
                      name="Attendance %"
                      fill="#0B2545"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Today's Classes / Assignments */}
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Assigned Courses & Schedule
                </h3>
                <Link
                  to="/teacher/classes"
                  className="text-xs font-semibold text-[#0B2545] hover:underline"
                >
                  View all
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {data.assignments.length === 0 ? (
                  <div className="py-8 text-center space-y-2.5">
                    <div className="text-sm font-medium text-slate-700">
                      No subjects assigned yet
                    </div>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      You can add a new subject directly while starting your first attendance session.
                    </p>
                    <Link
                      to="/teacher/start-session"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B2545] text-white text-xs font-semibold hover:bg-[#13315C]"
                    >
                      <span>Add Subject & Start Session</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                ) : (
                  data.assignments.map((a) => (
                    <div
                      key={a.id}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-sm font-semibold text-slate-900">
                          {a.subjectCode} · {a.subjectName}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          Section {a.sectionName} · {a.classroomCode || 'TBA'} ·{' '}
                          {a.scheduleSlot || 'Schedule flexible'}
                        </div>
                      </div>
                      <Link
                        to={`/teacher/start-session?subjectId=${a.subjectId}`}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        Launch
                      </Link>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Recent Submissions */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="font-display text-base font-bold text-slate-900">
                Recent Attendance Submissions
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Student</th>
                    <th className="py-3 px-4 font-semibold">Subject</th>
                    <th className="py-3 px-4 font-semibold text-right">Face Score</th>
                    <th className="py-3 px-4 font-semibold text-right">Distance</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.recentRecords.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{r.studentName}</div>
                        <div className="text-xs font-mono text-slate-500">
                          {r.registrationNo}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-mono text-slate-700">
                        {r.subjectCode}
                      </td>
                      <td className="py-3 px-4 text-right text-xs font-mono tabular-nums">
                        {r.faceScore != null ? `${(r.faceScore * 100).toFixed(1)}%` : '—'}
                      </td>
                      <td className="py-3 px-4 text-right text-xs font-mono tabular-nums">
                        {r.distanceMeters != null ? `${r.distanceMeters} m` : '—'}
                      </td>
                      <td className="py-3 px-4">
                        <StatusIndicator status={r.status} />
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
