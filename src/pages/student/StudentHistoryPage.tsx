import React, { useEffect, useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { StatusIndicator } from '../../components/StatusBadge';
import { useAuth } from '../../contexts/AuthContext';
import { apiFetch } from '../../lib/api';
import { exportToCSV } from '../../lib/exportReports';

interface HistoryItem {
  sessionId: number;
  sessionCode: string;
  subjectCode: string;
  subjectName: string;
  classroomCode: string;
  startedAt: string;
  status: string;
  verificationMethod: string | null;
  faceScore: number | null;
  distanceMeters: number | null;
}

export const StudentHistoryPage: React.FC = () => {
  const { user } = useAuth();
  const [rows, setRows] = useState<HistoryItem[]>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ history: HistoryItem[] }>('/api/student/dashboard')
      .then((res) => setRows(res.history))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      const matchesQ =
        !query.trim() ||
        r.subjectCode.toLowerCase().includes(query.toLowerCase()) ||
        r.subjectName.toLowerCase().includes(query.toLowerCase()) ||
        r.sessionCode.toLowerCase().includes(query.toLowerCase());
      const matchesStatus =
        statusFilter === 'ALL' || r.status === statusFilter;
      return matchesQ && matchesStatus;
    });
  }, [rows, query, statusFilter]);

  const handleExport = () => {
    exportToCSV(
      `OUTR_Attendance_${user?.studentProfile?.registrationNo || 'Student'}`,
      ['Date', 'Session Code', 'Subject Code', 'Subject Name', 'Room', 'Status', 'Face Score', 'Distance (m)'],
      filtered.map((r) => [
        new Date(r.startedAt).toLocaleString('en-IN'),
        r.sessionCode,
        r.subjectCode,
        r.subjectName,
        r.classroomCode,
        r.status,
        r.faceScore ?? '',
        r.distanceMeters ?? '',
      ])
    );
  };

  return (
    <AppShell
      title="Attendance History"
      subtitle="Complete audit trail of verified and missed classroom sessions"
    >
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search subject or session..."
                className="pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
              />
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {['ALL', 'PRESENT', 'ABSENT'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                    statusFilter === st
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 font-semibold">Date & Time</th>
                <th className="py-3 px-4 font-semibold">Session</th>
                <th className="py-3 px-4 font-semibold">Subject</th>
                <th className="py-3 px-4 font-semibold">Classroom</th>
                <th className="py-3 px-4 font-semibold text-right">Face Score</th>
                <th className="py-3 px-4 font-semibold text-right">Distance</th>
                <th className="py-3 px-4 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-slate-500">
                    Loading attendance records...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-slate-500">
                    No matching attendance records found.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.sessionId} className="hover:bg-slate-50">
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-600">
                      {new Date(r.startedAt).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-700">
                      {r.sessionCode}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{r.subjectCode}</div>
                      <div className="text-xs text-slate-500">{r.subjectName}</div>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-600">
                      {r.classroomCode}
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
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
};
