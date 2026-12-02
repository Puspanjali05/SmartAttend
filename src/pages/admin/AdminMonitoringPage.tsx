import React, { useEffect, useState } from 'react';
import { AppShell } from '../../components/AppShell';
import { StatusIndicator } from '../../components/StatusBadge';
import { apiFetch } from '../../lib/api';

interface SessionRow {
  id: number;
  sessionCode: string;
  status: string;
  startedAt: string;
  subjectCode: string;
  subjectName: string;
  teacherName: string;
  classroomCode: string;
  sectionName: string;
  presentCount: number;
  totalRecords: number;
}

interface VerificationRow {
  id: number;
  stage: string;
  outcome: string;
  reasonCode: string;
  details: string | null;
  ipAddress: string | null;
  createdAt: string;
  studentName: string | null;
  studentEmail: string | null;
  sessionCode: string | null;
}

export const AdminMonitoringPage: React.FC = () => {
  const [tab, setTab] = useState<'sessions' | 'security'>('sessions');
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [logs, setLogs] = useState<VerificationRow[]>([]);
  const [outcomeFilter, setOutcomeFilter] = useState<'ALL' | 'REJECTED' | 'PASS'>('ALL');

  useEffect(() => {
    apiFetch<{ sessions: SessionRow[] }>('/api/admin/sessions').then((res) =>
      setSessions(res.sessions)
    );
  }, []);

  useEffect(() => {
    const q = outcomeFilter === 'ALL' ? '' : `?outcome=${outcomeFilter}`;
    apiFetch<{ logs: VerificationRow[] }>(
      `/api/admin/verification-logs${q}`
    ).then((res) => setLogs(res.logs));
  }, [outcomeFilter]);

  return (
    <AppShell
      title="Attendance & Security Monitoring"
      subtitle="Live oversight of all campus sessions and rejected verification attempts"
    >
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('sessions')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                tab === 'sessions'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Attendance Sessions ({sessions.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('security')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                tab === 'security'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Verification Telemetry ({logs.length})
            </button>
          </div>

          {tab === 'security' && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['ALL', 'REJECTED', 'PASS'] as const).map((o) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => setOutcomeFilter(o)}
                  className={`px-3 py-1 text-xs font-medium rounded-md ${
                    outcomeFilter === o
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  {o}
                </button>
              ))}
            </div>
          )}
        </div>

        {tab === 'sessions' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">Date</th>
                  <th className="py-3 px-4 font-semibold">Session</th>
                  <th className="py-3 px-4 font-semibold">Subject</th>
                  <th className="py-3 px-4 font-semibold">Faculty</th>
                  <th className="py-3 px-4 font-semibold">Room</th>
                  <th className="py-3 px-4 font-semibold text-right">Verified</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sessions.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-600">
                      {new Date(s.startedAt).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-800">
                      {s.sessionCode}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{s.subjectCode}</div>
                      <div className="text-xs text-slate-500">Sec {s.sectionName}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{s.teacherName}</td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-600">
                      {s.classroomCode}
                    </td>
                    <td className="py-3 px-4 text-right text-xs font-mono tabular-nums">
                      {s.presentCount} / {s.totalRecords}
                    </td>
                    <td className="py-3 px-4">
                      <StatusIndicator status={s.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">Timestamp</th>
                  <th className="py-3 px-4 font-semibold">Student</th>
                  <th className="py-3 px-4 font-semibold">Stage</th>
                  <th className="py-3 px-4 font-semibold">Reason Code</th>
                  <th className="py-3 px-4 font-semibold">Details</th>
                  <th className="py-3 px-4 font-semibold">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {new Date(l.createdAt).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-semibold text-slate-900">
                        {l.studentName || 'Unknown'}
                      </div>
                      <div className="text-slate-500 font-mono">{l.ipAddress}</div>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-700">
                      {l.stage}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono font-semibold text-slate-800">
                      {l.reasonCode}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 max-w-xs">
                      {l.details}
                    </td>
                    <td className="py-3 px-4">
                      <StatusIndicator status={l.outcome} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
};
