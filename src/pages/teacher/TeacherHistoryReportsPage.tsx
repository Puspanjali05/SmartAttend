import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, ExternalLink, FileText } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { StatusIndicator } from '../../components/StatusBadge';
import { useAuth } from '../../contexts/AuthContext';
import { apiFetch } from '../../lib/api';
import { exportAttendancePDF, exportToCSV } from '../../lib/exportReports';

interface SessionHistoryRow {
  id: number;
  sessionCode: string;
  status: string;
  startedAt: string;
  subjectCode: string;
  subjectName: string;
  sectionName: string;
  classroomCode: string;
  presentCount: number;
  totalStudents: number;
  percentage: number;
}

export const TeacherHistoryReportsPage: React.FC<{ mode?: 'history' | 'reports' }> = ({
  mode = 'history',
}) => {
  const { user, metadata } = useAuth();
  const [sessions, setSessions] = useState<SessionHistoryRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ sessions: SessionHistoryRow[] }>('/api/teacher/history')
      .then((res) => setSessions(res.sessions))
      .finally(() => setLoading(false));
  }, []);

  const handleDownloadCSV = () => {
    exportToCSV(
      `OUTR_Faculty_Attendance_Report`,
      ['Session Code', 'Date', 'Subject', 'Section', 'Room', 'Present', 'Total', 'Rate (%)', 'Status'],
      sessions.map((s) => [
        s.sessionCode,
        new Date(s.startedAt).toLocaleString('en-IN'),
        `${s.subjectCode} - ${s.subjectName}`,
        s.sectionName,
        s.classroomCode,
        s.presentCount,
        s.totalStudents,
        s.percentage,
        s.status,
      ])
    );
  };

  const handleDownloadPDF = async () => {
    await exportAttendancePDF({
      filename: 'OUTR_Faculty_Attendance_Report.pdf',
      title: 'Faculty Session Attendance Report',
      subtitle: `Prepared by ${user?.fullName || 'Faculty'}`,
      customLogoUrl: metadata?.customLogoUrl,
      summaryLines: [
        `Faculty Member: ${user?.fullName} (${user?.email})`,
        `Total Sessions Conducted: ${sessions.length}`,
      ],
      columns: ['Session', 'Date', 'Subject', 'Room', 'Attended', 'Rate'],
      rows: sessions.map((s) => [
        s.sessionCode,
        new Date(s.startedAt).toLocaleDateString('en-IN'),
        `${s.subjectCode} (Sec ${s.sectionName})`,
        s.classroomCode,
        `${s.presentCount} / ${s.totalStudents}`,
        `${s.percentage}%`,
      ]),
    });
  };

  return (
    <AppShell
      title={mode === 'reports' ? 'Faculty Attendance Reports' : 'Session History'}
      subtitle="Historical attendance sessions and institutional PDF/CSV export"
      primaryAction={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadCSV}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPDF}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B2545] text-white text-xs font-semibold hover:bg-[#13315C]"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Download PDF</span>
          </button>
        </div>
      }
    >
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 font-semibold">Date</th>
                <th className="py-3 px-4 font-semibold">Session Code</th>
                <th className="py-3 px-4 font-semibold">Subject</th>
                <th className="py-3 px-4 font-semibold">Room</th>
                <th className="py-3 px-4 font-semibold text-right">Present</th>
                <th className="py-3 px-4 font-semibold text-right">Rate</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Monitor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-xs text-slate-500">
                    Loading sessions...
                  </td>
                </tr>
              ) : (
                sessions.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-600">
                      {new Date(s.startedAt).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-800">
                      {s.sessionCode}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{s.subjectCode}</div>
                      <div className="text-xs text-slate-500">
                        {s.subjectName} · Sec {s.sectionName}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-600">
                      {s.classroomCode}
                    </td>
                    <td className="py-3 px-4 text-right text-xs font-mono tabular-nums">
                      {s.presentCount} / {s.totalStudents}
                    </td>
                    <td className="py-3 px-4 text-right text-xs font-mono font-bold tabular-nums">
                      {s.percentage}%
                    </td>
                    <td className="py-3 px-4">
                      <StatusIndicator status={s.status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Link
                        to={`/teacher/session/${s.id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B2545] hover:underline"
                      >
                        <span>Open</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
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
