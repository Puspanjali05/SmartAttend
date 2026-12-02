import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, Plus, Trash2, X } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { useAuth } from '../../contexts/AuthContext';
import { apiFetch } from '../../lib/api';

interface TeacherRow {
  id: number;
  fullName: string;
  email: string;
  employeeId: string;
  designation: string;
  departmentCode: string;
  officeRoom?: string;
  assignments: Array<{
    id: number;
    subjectCode: string;
    subjectName: string;
    sectionName: string;
    scheduleSlot?: string;
  }>;
}

export const AdminTeachersPage: React.FC = () => {
  const { metadata } = useAuth();
  const [teachers, setTeachers] = useState<TeacherRow[]>([]);
  const [subjects, setSubjects] = useState<Array<{ id: number; code: string; name: string }>>([]);
  const [classrooms, setClassrooms] = useState<Array<{ id: number; code: string; name: string }>>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [assignTeacher, setAssignTeacher] = useState<TeacherRow | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    employeeId: '',
    designation: 'Assistant Professor',
    departmentId: '',
    officeRoom: '',
  });

  const [assignForm, setAssignForm] = useState({
    subjectId: '',
    sectionId: '',
    defaultClassroomId: '',
    scheduleSlot: 'Mon / Wed · 10:00 AM',
  });

  const load = useCallback(async () => {
    const [tRes, aRes, cRes] = await Promise.all([
      apiFetch<{ teachers: TeacherRow[] }>('/api/admin/teachers'),
      apiFetch<{ subjects: Array<{ id: number; code: string; name: string }> }>(
        '/api/admin/academics'
      ),
      apiFetch<{ classrooms: Array<{ id: number; code: string; name: string }> }>(
        '/api/admin/classrooms'
      ),
    ]);
    setTeachers(tRes.teachers);
    setSubjects(aRes.subjects);
    setClassrooms(cRes.classrooms);
    if (aRes.subjects[0]) {
      setAssignForm((p) => ({
        ...p,
        subjectId: p.subjectId || String(aRes.subjects[0].id),
        defaultClassroomId: p.defaultClassroomId || String(cRes.classrooms[0]?.id || ''),
      }));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!metadata) return;
    setForm((p) => ({
      ...p,
      departmentId: p.departmentId || String(metadata.departments[0]?.id || ''),
    }));
    setAssignForm((p) => ({
      ...p,
      sectionId: p.sectionId || String(metadata.sections[0]?.id || ''),
    }));
  }, [metadata]);

  const handleAddTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/admin/teachers', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setShowAdd(false);
      setForm({
        fullName: '',
        email: '',
        employeeId: '',
        designation: 'Assistant Professor',
        departmentId: String(metadata?.departments[0]?.id || ''),
        officeRoom: '',
      });
      setNotice('Faculty member added.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add faculty member.');
    }
  };

  const handleAssignSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTeacher) return;
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/admin/teacher-subjects', {
        method: 'POST',
        body: JSON.stringify({
          teacherId: assignTeacher.id,
          ...assignForm,
        }),
      });
      setAssignTeacher(null);
      setNotice('Subject assigned to faculty member.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign subject.');
    }
  };

  const removeAssignment = async (assignmentId: number) => {
    setError(null);
    try {
      await apiFetch(`/api/admin/teacher-subjects/${assignmentId}`, {
        method: 'DELETE',
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove assignment.');
    }
  };

  const deleteTeacher = async (t: TeacherRow) => {
    setError(null);
    setNotice(null);
    setDeletingId(t.id);
    try {
      await apiFetch(`/api/admin/teachers/${t.id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      setTeachers((prev) => prev.filter((item) => item.id !== t.id));
      setNotice(`Removed faculty record for ${t.fullName}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete faculty.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <AppShell
      title="Faculty & Subject Assignments"
      subtitle="Manage OUTR faculty records and allocate teaching subjects per section"
      primaryAction={
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B2545] text-white text-xs sm:text-sm font-semibold hover:bg-[#13315C] whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Add Faculty</span>
        </button>
      }
    >
      <div className="space-y-4">
        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800"
          >
            {error}
          </div>
        )}
        {notice && (
          <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
            {notice}
          </div>
        )}
        {teachers.map((t) => (
          <div
            key={t.id}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-mono text-slate-500">
                  {t.employeeId} · {t.departmentCode} · {t.officeRoom || 'OUTR'}
                </div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  {t.fullName}
                </h2>
                <div className="text-xs text-slate-500">
                  {t.designation} · {t.email}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAssignTeacher(t)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Assign Subject</span>
                </button>
                {confirmDeleteId === t.id ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={deletingId === t.id}
                      onClick={() => deleteTeacher(t)}
                      className="px-3 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-semibold hover:bg-rose-800 disabled:opacity-60"
                    >
                      {deletingId === t.id ? 'Deleting...' : 'Confirm Delete'}
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === t.id}
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteId(t.id);
                      setError(null);
                    }}
                    className="p-2 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50"
                    title="Delete faculty"
                    aria-label={`Delete ${t.fullName}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100">
              <div className="text-xs font-semibold text-slate-700 mb-2">
                Assigned Subjects ({t.assignments.length})
              </div>
              {t.assignments.length === 0 ? (
                <div className="text-xs text-slate-400">No subjects assigned yet.</div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {t.assignments.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-slate-900">
                          {a.subjectCode}
                        </span>{' '}
                        · {a.subjectName} (Sec {a.sectionName})
                      </div>
                      <button
                        type="button"
                        onClick={() => removeAssignment(a.id)}
                        className="text-slate-400 hover:text-rose-700 ml-2"
                        title="Remove assignment"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Add Faculty Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-slate-900">
              Add Faculty Member
            </h3>
            <form onSubmit={handleAddTeacher} className="space-y-3">
              <input
                required
                placeholder="Full Name (e.g. Dr. Ramesh Panda)"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="email"
                required
                placeholder="OUTR Faculty Email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Employee ID (OUTR-CSE-125)"
                  value={form.employeeId}
                  onChange={(e) =>
                    setForm({ ...form, employeeId: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                />
                <input
                  placeholder="Office Room (AB-315)"
                  value={form.officeRoom}
                  onChange={(e) =>
                    setForm({ ...form, officeRoom: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <input
                required
                placeholder="Designation"
                value={form.designation}
                onChange={(e) =>
                  setForm({ ...form, designation: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <select
                value={form.departmentId}
                onChange={(e) =>
                  setForm({ ...form, departmentId: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {metadata?.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#0B2545] text-white text-xs font-semibold"
                >
                  Save Faculty
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Subject Modal */}
      {assignTeacher && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-slate-900">
              Assign Subject to {assignTeacher.fullName}
            </h3>
            <form onSubmit={handleAssignSubject} className="space-y-3">
              <select
                value={assignForm.subjectId}
                onChange={(e) =>
                  setAssignForm({ ...assignForm, subjectId: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
              <select
                value={assignForm.sectionId}
                onChange={(e) =>
                  setAssignForm({ ...assignForm, sectionId: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {metadata?.sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    Section {s.name}
                  </option>
                ))}
              </select>
              <select
                value={assignForm.defaultClassroomId}
                onChange={(e) =>
                  setAssignForm({
                    ...assignForm,
                    defaultClassroomId: e.target.value,
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {classrooms.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
              <input
                placeholder="Schedule Slot (e.g. Mon/Wed · 10:00 AM)"
                value={assignForm.scheduleSlot}
                onChange={(e) =>
                  setAssignForm({ ...assignForm, scheduleSlot: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAssignTeacher(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#0B2545] text-white text-xs font-semibold"
                >
                  Assign Course
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
};
