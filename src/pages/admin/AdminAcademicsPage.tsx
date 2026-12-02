import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { apiFetch } from '../../lib/api';

interface AcademicsData {
  departments: Array<{ id: number; code: string; name: string; hodName?: string }>;
  programs: Array<{ id: number; code: string; name: string; durationYears: number }>;
  semesters: Array<{ id: number; number: number; name: string; academicYear: string }>;
  sections: Array<{ id: number; name: string }>;
  subjects: Array<{
    id: number;
    code: string;
    name: string;
    credits: number;
    departmentId: number;
    semesterId: number;
  }>;
}

export const AdminAcademicsPage: React.FC = () => {
  const [data, setData] = useState<AcademicsData | null>(null);
  const [deptForm, setDeptForm] = useState({ code: '', name: '', hodName: '' });
  const [subForm, setSubForm] = useState({
    code: '',
    name: '',
    credits: '4',
    departmentId: '',
    semesterId: '',
  });

  const load = async () => {
    const res = await apiFetch<AcademicsData>('/api/admin/academics');
    setData(res);
    setSubForm((p) => ({
      ...p,
      departmentId: p.departmentId || String(res.departments[0]?.id || ''),
      semesterId: p.semesterId || String(res.semesters[0]?.id || ''),
    }));
  };

  useEffect(() => {
    load();
  }, []);

  const addDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/departments', {
      method: 'POST',
      body: JSON.stringify(deptForm),
    });
    setDeptForm({ code: '', name: '', hodName: '' });
    await load();
  };

  const addSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/subjects', {
      method: 'POST',
      body: JSON.stringify(subForm),
    });
    setSubForm((p) => ({ ...p, code: '', name: '' }));
    await load();
  };

  return (
    <AppShell
      title="Departments, Programs & Subjects"
      subtitle="Academic structure configuration for Odisha University of Technology and Research"
    >
      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Departments */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="font-display text-base font-bold text-slate-900 mb-3">
                Academic Departments ({data.departments.length})
              </h2>
              <div className="divide-y divide-slate-100">
                {data.departments.map((d) => (
                  <div key={d.id} className="py-2.5">
                    <div className="text-sm font-semibold text-slate-900">
                      {d.code} · {d.name}
                    </div>
                    <div className="text-xs text-slate-500">
                      HoD: {d.hodName || 'Assigned'}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="font-display text-sm font-bold text-slate-900 mb-3">
                Add New Department
              </h3>
              <form onSubmit={addDepartment} className="space-y-3">
                <input
                  required
                  placeholder="Code (e.g. CIVIL)"
                  value={deptForm.code}
                  onChange={(e) =>
                    setDeptForm({ ...deptForm, code: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                />
                <input
                  required
                  placeholder="Department Name"
                  value={deptForm.name}
                  onChange={(e) =>
                    setDeptForm({ ...deptForm, name: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  placeholder="Head of Department"
                  value={deptForm.hodName}
                  onChange={(e) =>
                    setDeptForm({ ...deptForm, hodName: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  className="w-full py-2 rounded-lg bg-[#0B2545] text-white text-xs font-semibold hover:bg-[#13315C] inline-flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Department</span>
                </button>
              </form>
            </div>
          </div>

          {/* Subjects & Curriculum */}
          <div className="lg:col-span-7 space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h2 className="font-display text-base font-bold text-slate-900">
                  University Curriculum Subjects ({data.subjects.length})
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Code</th>
                      <th className="py-2.5 px-4 font-semibold">Subject Title</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Credits</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.subjects.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2.5 px-4 font-mono text-xs font-bold text-slate-800">
                          {s.code}
                        </td>
                        <td className="py-2.5 px-4 text-slate-900">{s.name}</td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                          {s.credits}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="font-display text-sm font-bold text-slate-900 mb-3">
                Add Curriculum Subject
              </h3>
              <form onSubmit={addSubject} className="grid grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Subject Code (e.g. PCS5J005)"
                  value={subForm.code}
                  onChange={(e) => setSubForm({ ...subForm, code: e.target.value })}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                />
                <input
                  type="number"
                  required
                  min={1}
                  max={6}
                  placeholder="Credits"
                  value={subForm.credits}
                  onChange={(e) =>
                    setSubForm({ ...subForm, credits: e.target.value })
                  }
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
                <input
                  required
                  placeholder="Subject Name"
                  value={subForm.name}
                  onChange={(e) => setSubForm({ ...subForm, name: e.target.value })}
                  className="col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <select
                  value={subForm.departmentId}
                  onChange={(e) =>
                    setSubForm({ ...subForm, departmentId: e.target.value })
                  }
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {data.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code}
                    </option>
                  ))}
                </select>
                <select
                  value={subForm.semesterId}
                  onChange={(e) =>
                    setSubForm({ ...subForm, semesterId: e.target.value })
                  }
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {data.semesters.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="col-span-2 py-2 rounded-lg bg-[#0B2545] text-white text-xs font-semibold hover:bg-[#13315C]"
                >
                  Add Subject
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
};
