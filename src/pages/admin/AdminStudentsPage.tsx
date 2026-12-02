import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Trash2, UserCheck, UserX } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { useAuth } from '../../contexts/AuthContext';
import { apiFetch } from '../../lib/api';

interface StudentRow {
  id: number;
  userId: number;
  fullName: string;
  email: string;
  isActive: boolean;
  registrationNo: string;
  rollNumber: string;
  departmentId: number;
  departmentCode: string;
  programCode: string;
  semesterNumber: number;
  sectionName: string;
  batchYear: number;
  faceEnrolled: boolean;
}

export const AdminStudentsPage: React.FC = () => {
  const { metadata } = useAuth();
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [q, setQ] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    registrationNo: '',
    rollNumber: '',
    departmentId: '',
    programId: '',
    semesterId: '',
    sectionId: '',
    batchYear: '2023',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadStudents = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (deptFilter) params.set('departmentId', deptFilter);
      const res = await apiFetch<{ students: StudentRow[] }>(
        `/api/admin/students?${params.toString()}`
      );
      setStudents(res.students);
    } finally {
      setLoading(false);
    }
  }, [q, deptFilter]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  useEffect(() => {
    if (!metadata) return;
    setForm((prev) => ({
      ...prev,
      departmentId: prev.departmentId || String(metadata.departments[0]?.id || ''),
      programId: prev.programId || String(metadata.programs[0]?.id || ''),
      semesterId: prev.semesterId || String(metadata.semesters[0]?.id || ''),
      sectionId: prev.sectionId || String(metadata.sections[0]?.id || ''),
    }));
  }, [metadata]);

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiFetch('/api/admin/students', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setShowAdd(false);
      setForm((p) => ({
        ...p,
        fullName: '',
        email: '',
        registrationNo: '',
        rollNumber: '',
      }));
      await loadStudents();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create student.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (st: StudentRow) => {
    await apiFetch(`/api/admin/students/${st.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !st.isActive }),
    });
    await loadStudents();
  };

  const deleteStudent = async (st: StudentRow) => {
    await apiFetch(`/api/admin/students/${st.id}`, { method: 'DELETE' });
    await loadStudents();
  };

  return (
    <AppShell
      title="Student Directory & Permissions"
      subtitle="Add, search, activate/deactivate, and manage OUTR student accounts"
      primaryAction={
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B2545] text-white text-xs sm:text-sm font-semibold hover:bg-[#13315C] whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Add Student</span>
        </button>
      }
    >
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name, reg no, email..."
              className="pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
            />
          </div>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="">All Departments</option>
            {metadata?.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 font-semibold">Student</th>
                <th className="py-3 px-4 font-semibold">Reg / Roll</th>
                <th className="py-3 px-4 font-semibold">Program</th>
                <th className="py-3 px-4 font-semibold">Biometric</th>
                <th className="py-3 px-4 font-semibold">Account</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                    Loading students...
                  </td>
                </tr>
              ) : (
                students.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{st.fullName}</div>
                      <div className="text-xs text-slate-500">{st.email}</div>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-700">
                      {st.registrationNo} · {st.rollNumber}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {st.departmentCode} · Sem {st.semesterNumber} Sec {st.sectionName}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      {st.faceEnrolled ? (
                        <span className="text-emerald-700">Enrolled</span>
                      ) : (
                        <span className="text-amber-700">Pending</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      {st.isActive ? (
                        <span className="text-emerald-700">Active</span>
                      ) : (
                        <span className="text-rose-700">Suspended</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleActive(st)}
                        title={st.isActive ? 'Suspend account' : 'Activate account'}
                        className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-100"
                      >
                        {st.isActive ? (
                          <UserX className="w-3.5 h-3.5" />
                        ) : (
                          <UserCheck className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteStudent(st)}
                        title="Delete student"
                        className="p-1.5 rounded border border-rose-200 text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Student Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-slate-900">
              Add OUTR Student Record
            </h3>
            {error && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                {error}
              </div>
            )}
            <form onSubmit={handleAddStudent} className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name
                </label>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  University Email
                </label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Registration No.
                </label>
                <input
                  required
                  value={form.registrationNo}
                  onChange={(e) =>
                    setForm({ ...form, registrationNo: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Roll No.
                </label>
                <input
                  required
                  value={form.rollNumber}
                  onChange={(e) =>
                    setForm({ ...form, rollNumber: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Department
                </label>
                <select
                  value={form.departmentId}
                  onChange={(e) =>
                    setForm({ ...form, departmentId: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {metadata?.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Section
                </label>
                <select
                  value={form.sectionId}
                  onChange={(e) => setForm({ ...form, sectionId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {metadata?.sections.map((s) => (
                    <option key={s.id} value={s.id}>
                      Section {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#0B2545] text-white text-xs font-semibold"
                >
                  {saving ? 'Saving...' : 'Create Student (Default Pass: Outr@2026)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
};
