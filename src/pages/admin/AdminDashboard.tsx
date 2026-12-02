import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '../../components/AppShell';
import { StatusIndicator } from '../../components/StatusBadge';
import { apiFetch } from '../../lib/api';

interface AdminDashboardData {
  kpis: {
    totalStudents: number;
    totalTeachers: number;
    totalDepartments: number;
    totalSubjects: number;
    activeSessions: number;
    overallAttendancePct: number;
    suspiciousCount: number;
  };
  attendanceTrend: Array<{
    date: string;
    present: number;
    absent: number;
    rate: number;
  }>;
  rejectionBreakdown: Array<{
    reason: string;
    total: number;
  }>;
  recentSessions: Array<{
    id: number;
    sessionCode: string;
    status: string;
    startedAt: string;
    subjectCode: string;
    subjectName: string;
    teacherName: string;
    classroomCode: string;
  }>;
  suspiciousAttempts: Array<{
    id: number;
    stage: string;
    outcome: string;
    reasonCode: string;
    details: string | null;
    ipAddress: string | null;
    createdAt: string;
    studentName: string | null;
  }>;
}

export const AdminDashboard: React.FC = () => {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<AdminDashboardData>('/api/admin/dashboard')
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell
      title="University Administration Overview"
      subtitle="Institution-wide attendance telemetry, security rejections, and campus governance"
      primaryAction={
        <Link
          to="/admin/reports"
          className="inline-flex items-center px-4 py-2 rounded-lg bg-[#0B2545] text-white text-xs sm:text-sm font-semibold hover:bg-[#13315C] whitespace-nowrap"
        >
          Generate Reports
        </Link>
      }
    >
      {loading && (
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse"
            />
          ))}
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
          {error}
        </div>
      )}

      {data && (
        <div className="space-y-6">
          {/* KPI Grid */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Students</div>
              <div className="font-display text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {data.kpis.totalStudents}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Faculty</div>
              <div className="font-display text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {data.kpis.totalTeachers}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Departments</div>
              <div className="font-display text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {data.kpis.totalDepartments}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Subjects</div>
              <div className="font-display text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {data.kpis.totalSubjects}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Active Sessions</div>
              <div className="font-display text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
                {data.kpis.activeSessions}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Overall Attendance</div>
              <div className="font-display text-2xl font-bold text-[#0B2545] mt-1 tabular-nums">
                {data.kpis.overallAttendancePct}%
              </div>
            </div>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="font-display text-base font-bold text-slate-900">
                University Attendance Rate Trend
              </h2>
              <p className="text-xs text-slate-500 mb-4">
                Daily verified attendance percentage across OUTR sessions
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.attendanceTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="rate"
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

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-1">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Blocked Proxy & Anomaly Causes
                </h2>
                <span className="text-xs font-mono font-bold text-rose-700 tabular-nums">
                  {data.kpis.suspiciousCount} blocked
                </span>
              </div>
              <p className="text-xs text-slate-500 mb-4">
                Rejected verification attempts grouped by security reason
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.rejectionBreakdown} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis
                      type="category"
                      dataKey="reason"
                      width={130}
                      tick={{ fontSize: 10, fill: '#334155' }}
                    />
                    <Tooltip />
                    <Bar dataKey="total" name="Rejected" fill="#DC2626" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Tables */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Recent Attendance Sessions
                </h3>
                <Link
                  to="/admin/monitoring"
                  className="text-xs font-semibold text-[#0B2545] hover:underline"
                >
                  Monitor all
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Session</th>
                      <th className="py-2.5 px-4 font-semibold">Subject & Faculty</th>
                      <th className="py-2.5 px-4 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.recentSessions.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono text-slate-700">
                          <div>{s.sessionCode}</div>
                          <div className="text-[11px] text-slate-400">{s.classroomCode}</div>
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-semibold text-slate-900">{s.subjectCode}</div>
                          <div className="text-slate-500">{s.teacherName}</div>
                        </td>
                        <td className="py-2.5 px-4">
                          <StatusIndicator status={s.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Suspicious / Rejected Attempts
                </h3>
                <Link
                  to="/admin/monitoring"
                  className="text-xs font-semibold text-[#0B2545] hover:underline"
                >
                  Security logs
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {data.suspiciousAttempts.slice(0, 6).map((a) => (
                  <div key={a.id} className="px-5 py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900">
                        {a.studentName || 'Student'} · {a.reasonCode}
                      </span>
                      <StatusIndicator status={a.outcome} />
                    </div>
                    <div className="text-xs text-slate-600">{a.details}</div>
                    <div className="text-[11px] font-mono text-slate-400">
                      Stage: {a.stage} · IP: {a.ipAddress || 'n/a'} ·{' '}
                      {new Date(a.createdAt).toLocaleString('en-IN')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
};
