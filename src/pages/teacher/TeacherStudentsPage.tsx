import React, { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { apiFetch } from '../../lib/api';

interface TeacherStudentRow {
  studentId: number;
  registrationNo: string;
  rollNumber: string;
  fullName: string;
  email: string;
  departmentCode: string;
  sectionName: string;
  subjectCode: string;
  subjectName: string;
  presentCount: number;
  totalClasses: number;
  attendancePct: number;
}

export const TeacherStudentsPage: React.FC = () => {
  const [rows, setRows] = useState<TeacherStudentRow[]>([]);
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ students: TeacherStudentRow[] }>('/api/teacher/students')
      .then((res) => setRows(res.students))
      .finally(() => setLoading(false));
  }, []);

  const subjectCodes = useMemo(
    () => Array.from(new Set(rows.map((r) => r.subjectCode))),
    [rows]
  );

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      const matchQ =
        !search.trim() ||
        r.fullName.toLowerCase().includes(search.toLowerCase()) ||
        r.registrationNo.toLowerCase().includes(search.toLowerCase()) ||
        r.rollNumber.toLowerCase().includes(search.toLowerCase());
      const matchSub =
        subjectFilter === 'ALL' || r.subjectCode === subjectFilter;
      return matchQ && matchSub;
    });
  }, [rows, search, subjectFilter]);

  return (
    <AppShell
      title="Enrolled Student Roster"
      subtitle="Subject-wise student attendance standing across your assigned classes"
    >
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, reg no, or roll..."
              className="pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
            />
          </div>
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">All Assigned Subjects</option>
            {subjectCodes.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 font-semibold">Student</th>
                <th className="py-3 px-4 font-semibold">Reg / Roll No.</th>
                <th className="py-3 px-4 font-semibold">Subject</th>
                <th className="py-3 px-4 font-semibold text-right">Attended</th>
                <th className="py-3 px-4 font-semibold text-right">Percentage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                    Loading roster...
                  </td>
                </tr>
              ) : (
                filtered.map((r, idx) => (
                  <tr
                    key={`${r.studentId}-${r.subjectCode}-${idx}`}
                    className="hover:bg-slate-50"
                  >
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{r.fullName}</div>
                      <div className="text-xs text-slate-500">{r.email}</div>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-700">
                      {r.registrationNo} · {r.rollNumber}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span className="font-mono font-semibold text-slate-800">
                        {r.subjectCode}
                      </span>{' '}
                      · Sec {r.sectionName}
                    </td>
                    <td className="py-3 px-4 text-right text-xs font-mono tabular-nums">
                      {r.presentCount} / {r.totalClasses}
                    </td>
                    <td
                      className={`py-3 px-4 text-right text-xs font-mono font-bold tabular-nums ${
                        r.attendancePct >= 75 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {r.attendancePct}%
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
