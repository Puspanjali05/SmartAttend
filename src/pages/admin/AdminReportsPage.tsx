import React, { useEffect, useState } from 'react';
import { Download, FileText } from 'lucide-react';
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
import { useAuth } from '../../contexts/AuthContext';
import { apiFetch } from '../../lib/api';
import { exportAttendancePDF, exportToCSV } from '../../lib/exportReports';

interface ReportsData {
  studentReport: Array<{
    id: number;
    registrationNo: string;
    rollNumber: string;
    fullName: string;
    departmentCode: string;
    sectionName: string;
    classesAttended: number;
    totalClasses: number;
    percentage: number;
  }>;
  subjectReport: Array<{
    id: number;
    code: string;
    name: string;
    sessionsHeld: number;
    presentCount: number;
    totalMarked: number;
    percentage: number;
  }>;
}

export const AdminReportsPage: React.FC = () => {
  const { metadata } = useAuth();
  const [data, setData] = useState<ReportsData | null>(null);

  useEffect(() => {
    apiFetch<ReportsData>('/api/admin/reports').then(setData);
  }, []);

  const exportStudentPDF = async () => {
    if (!data) return;
    await exportAttendancePDF({
      filename: 'OUTR_Institutional_Attendance_Report.pdf',
      title: 'University-Wide Student Attendance Summary',
      subtitle: 'Academic Session 2026-27',
      customLogoUrl: metadata?.customLogoUrl,
      summaryLines: [
        `Total Enrolled Students Reported: ${data.studentReport.length}`,
        `Total Subjects Tracked: ${data.subjectReport.length}`,
      ],
      columns: ['Reg No.', 'Roll No.', 'Student Name', 'Dept / Sec', 'Attended', 'Rate'],
      rows: data.studentReport.map((s) => [
        s.registrationNo,
        s.rollNumber,
        s.fullName,
        `${s.departmentCode} / ${s.sectionName}`,
        `${s.classesAttended} / ${s.totalClasses}`,
        `${s.percentage}%`,
      ]),
    });
  };

  const exportStudentCSV = () => {
    if (!data) return;
    exportToCSV(
      'OUTR_Student_Attendance_Summary',
      ['Registration No', 'Roll Number', 'Full Name', 'Department', 'Section', 'Attended', 'Total', 'Percentage'],
      data.studentReport.map((s) => [
        s.registrationNo,
        s.rollNumber,
        s.fullName,
        s.departmentCode,
        s.sectionName,
        s.classesAttended,
        s.totalClasses,
        s.percentage,
      ])
    );
  };

  return (
    <AppShell
      title="Institution-Wide Attendance Reports"
      subtitle="Subject and student compliance reports formatted for OUTR academic audits"
      primaryAction={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={exportStudentCSV}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={exportStudentPDF}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B2545] text-white text-xs font-semibold hover:bg-[#13315C]"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Download Official PDF</span>
          </button>
        </div>
      }
    >
      {data && (
        <div className="space-y-6">
          {/* Subject Analytics Chart */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="font-display text-base font-bold text-slate-900 mb-1">
              Subject-wise Attendance Distribution
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Aggregate attendance rate across university curriculum courses
            </p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.subjectReport}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip />
                  <Bar
                    dataKey="percentage"
                    name="Attendance %"
                    fill="#0B2545"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Student Summary Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="font-display text-base font-bold text-slate-900">
                Student Compliance Standing
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Reg No.</th>
                    <th className="py-3 px-4 font-semibold">Student</th>
                    <th className="py-3 px-4 font-semibold">Dept / Sec</th>
                    <th className="py-3 px-4 font-semibold text-right">Attended</th>
                    <th className="py-3 px-4 font-semibold text-right">Overall %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.studentReport.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 text-xs font-mono text-slate-700">
                        {s.registrationNo}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{s.fullName}</div>
                        <div className="text-xs font-mono text-slate-500">
                          {s.rollNumber}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {s.departmentCode} · Sec {s.sectionName}
                      </td>
                      <td className="py-3 px-4 text-right text-xs font-mono tabular-nums">
                        {s.classesAttended} / {s.totalClasses}
                      </td>
                      <td
                        className={`py-3 px-4 text-right text-xs font-mono font-bold tabular-nums ${
                          s.percentage >= 75 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {s.percentage}%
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
