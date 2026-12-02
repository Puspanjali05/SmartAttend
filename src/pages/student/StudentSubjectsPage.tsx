import React, { useEffect, useState } from 'react';
import { AppShell } from '../../components/AppShell';
import { apiFetch } from '../../lib/api';

interface SubjectDetail {
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  credits: number;
  presentCount: number;
  totalClasses: number;
  percentage: number;
  missedSessions: Array<{
    sessionCode: string;
    date: string;
    classroomCode: string;
  }>;
}

export const StudentSubjectsPage: React.FC = () => {
  const [subjects, setSubjects] = useState<SubjectDetail[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ subjectBreakdown: SubjectDetail[] }>('/api/student/dashboard')
      .then((res) => setSubjects(res.subjectBreakdown))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell
      title="Subject-wise Attendance & Missed Classes"
      subtitle="Detailed breakdown of attended sessions and missed classes across enrolled subjects"
    >
      {loading ? (
        <div className="h-40 bg-white border border-slate-200 rounded-xl animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {subjects.map((sub) => (
            <div
              key={sub.subjectId}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-mono text-slate-500">
                    {sub.subjectCode} · {sub.credits} Credits
                  </div>
                  <h2 className="font-display text-base font-bold text-slate-900 mt-0.5">
                    {sub.subjectName}
                  </h2>
                </div>
                <div className="text-right">
                  <div
                    className={`font-display text-xl font-bold tabular-nums ${
                      sub.percentage >= 75 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {sub.percentage}%
                  </div>
                  <div className="text-xs text-slate-500 tabular-nums">
                    {sub.presentCount}/{sub.totalClasses} classes
                  </div>
                </div>
              </div>

              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    sub.percentage >= 75 ? 'bg-[#0B2545]' : 'bg-rose-600'
                  }`}
                  style={{ width: `${Math.min(100, sub.percentage)}%` }}
                />
              </div>

              <div className="pt-2 border-t border-slate-100">
                <div className="text-xs font-semibold text-slate-700 mb-2">
                  Missed Classes ({sub.missedSessions.length})
                </div>
                {sub.missedSessions.length === 0 ? (
                  <div className="text-xs text-emerald-700">
                    No missed classes recorded in this subject.
                  </div>
                ) : (
                  <ul className="space-y-1.5">
                    {sub.missedSessions.map((m) => (
                      <li
                        key={m.sessionCode}
                        className="text-xs text-slate-600 flex items-center justify-between font-mono tabular-nums"
                      >
                        <span>
                          {new Date(m.date).toLocaleDateString('en-IN')} · {m.classroomCode}
                        </span>
                        <span className="text-rose-700">{m.sessionCode}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
};
