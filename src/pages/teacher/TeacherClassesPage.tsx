import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { QrCode } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { apiFetch } from '../../lib/api';

interface TeacherClass {
  id: number;
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  credits: number;
  sectionId: number;
  sectionName: string;
  classroomCode: string;
  classroomName: string;
  scheduleSlot: string;
  enrolledCount: number;
}

export const TeacherClassesPage: React.FC = () => {
  const [classes, setClasses] = useState<TeacherClass[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ classes: TeacherClass[] }>('/api/teacher/classes')
      .then((res) => setClasses(res.classes))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell
      title="My Assigned Classes"
      subtitle="Courses, sections, and classroom schedules assigned by OUTR Administration"
    >
      {loading ? (
        <div className="h-36 bg-white border border-slate-200 rounded-xl animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {classes.map((c) => (
            <div
              key={c.id}
              className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="text-xs font-mono text-slate-500">
                  {c.subjectCode} · Section {c.sectionName} · {c.credits} Credits
                </div>
                <h2 className="font-display text-lg font-bold text-slate-900 mt-1">
                  {c.subjectName}
                </h2>
                <div className="text-xs text-slate-600 mt-2 space-y-1">
                  <div>Schedule: {c.scheduleSlot || 'TBA'}</div>
                  <div>
                    Default Room: {c.classroomCode} ({c.classroomName})
                  </div>
                  <div className="tabular-nums">
                    Enrolled Students: {c.enrolledCount}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end">
                <Link
                  to={`/teacher/start-session?subjectId=${c.subjectId}`}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B2545] text-white text-xs font-semibold hover:bg-[#13315C]"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Start Session</span>
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
};
