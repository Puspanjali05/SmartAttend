import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Play, Plus, X } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { apiFetch } from '../../lib/api';

interface AssignmentOption {
  id: number;
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  credits?: number;
  sectionId: number;
  sectionName: string;
  defaultClassroomId: number | null;
}

interface ClassroomOption {
  id: number;
  code: string;
  name: string;
  radiusMeters: number;
}

interface SectionOption {
  id: number;
  name: string;
  programCode: string;
  programName: string;
  semesterNumber: number;
}

interface SemesterOption {
  id: number;
  number: number;
  name: string;
}

const GEOFENCE_PRESETS: Array<{ meters: number; label: string }> = [
  { meters: 30, label: '30m — Strict Room Perimeter' },
  { meters: 50, label: '50m — Standard Lab / Hall' },
  { meters: 60, label: '60m — Standard Classroom' },
  { meters: 75, label: '75m — Lecture Hall Zone' },
  { meters: 100, label: '100m — Department Wing' },
  { meters: 150, label: '150m — Extended Block Perimeter' },
  { meters: 250, label: '250m — Wide Campus Sector' },
];

export const StartSessionPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [assignments, setAssignments] = useState<AssignmentOption[]>([]);
  const [classrooms, setClassrooms] = useState<ClassroomOption[]>([]);
  const [sections, setSections] = useState<SectionOption[]>([]);
  const [semesters, setSemesters] = useState<SemesterOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedAssignmentId, setSelectedAssignmentId] = useState('');
  const [classroomId, setClassroomId] = useState('');
  const [geofenceRadiusMeters, setGeofenceRadiusMeters] = useState('60');
  const [durationMinutes, setDurationMinutes] = useState('10');
  const [qrRotationSeconds, setQrRotationSeconds] = useState('20');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Add New Subject inline panel state
  const [showAddSubject, setShowAddSubject] = useState(false);
  const [newSubCode, setNewSubCode] = useState('');
  const [newSubName, setNewSubName] = useState('');
  const [newSubSectionId, setNewSubSectionId] = useState('');
  const [newSubSemesterId, setNewSubSemesterId] = useState('');
  const [newSubCredits, setNewSubCredits] = useState('4');
  const [newSubScheduleSlot, setNewSubScheduleSlot] = useState('');
  const [creatingSubject, setCreatingSubject] = useState(false);
  const [subjectError, setSubjectError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{
      assignments: AssignmentOption[];
      classrooms: ClassroomOption[];
      sections: SectionOption[];
      semesters: SemesterOption[];
    }>('/api/teacher/dashboard')
      .then((res) => {
        setAssignments(res.assignments);
        setClassrooms(res.classrooms);
        setSections(res.sections || []);
        setSemesters(res.semesters || []);

        const paramSubId = searchParams.get('subjectId');
        const matched = paramSubId
          ? res.assignments.find((a) => String(a.subjectId) === paramSubId)
          : res.assignments[0];

        if (matched) {
          setSelectedAssignmentId(String(matched.id));
        } else if (res.assignments.length === 0) {
          setShowAddSubject(true);
        }

        const initialRoom =
          (matched?.defaultClassroomId &&
            res.classrooms.find((c) => c.id === matched.defaultClassroomId)) ||
          res.classrooms[0];

        if (initialRoom) {
          setClassroomId(String(initialRoom.id));
          setGeofenceRadiusMeters(String(initialRoom.radiusMeters));
        }

        if (res.sections?.[0]) {
          setNewSubSectionId(String(res.sections[0].id));
        }
        const defaultSem =
          res.semesters?.find((s) => s.number === 5) || res.semesters?.[0];
        if (defaultSem) {
          setNewSubSemesterId(String(defaultSem.id));
        }
      })
      .catch((err) => {
        setError(
          err instanceof Error
            ? err.message
            : 'Failed to load session configuration.'
        );
      })
      .finally(() => setLoading(false));
  }, [searchParams]);

  const selectedClassroom = useMemo(
    () => classrooms.find((c) => String(c.id) === classroomId) || null,
    [classrooms, classroomId]
  );

  const geofenceOptions = useMemo(() => {
    const base = [...GEOFENCE_PRESETS];
    if (
      selectedClassroom &&
      !base.some((p) => p.meters === selectedClassroom.radiusMeters)
    ) {
      base.push({
        meters: selectedClassroom.radiusMeters,
        label: `${selectedClassroom.radiusMeters}m — ${selectedClassroom.code} Classroom Default`,
      });
    }
    return base.sort((a, b) => a.meters - b.meters);
  }, [selectedClassroom]);

  const handleAssignmentChange = (id: string) => {
    setSelectedAssignmentId(id);
    const found = assignments.find((a) => String(a.id) === id);
    if (found?.defaultClassroomId) {
      const roomId = String(found.defaultClassroomId);
      setClassroomId(roomId);
      const room = classrooms.find((c) => String(c.id) === roomId);
      if (room) {
        setGeofenceRadiusMeters(String(room.radiusMeters));
      }
    }
  };

  const handleClassroomChange = (id: string) => {
    setClassroomId(id);
    const room = classrooms.find((c) => String(c.id) === id);
    if (room) {
      setGeofenceRadiusMeters(String(room.radiusMeters));
    }
  };

  const handleCreateSubject = async () => {
    setSubjectError(null);
    setNotice(null);

    if (!newSubCode.trim() || !newSubName.trim()) {
      setSubjectError('Please enter both Subject Code and Subject Name.');
      return;
    }
    if (!newSubSectionId || !newSubSemesterId) {
      setSubjectError('Please select a Section and Semester for the new subject.');
      return;
    }

    setCreatingSubject(true);
    try {
      const res = await apiFetch<{ assignment: AssignmentOption }>(
        '/api/teacher/subjects',
        {
          method: 'POST',
          body: JSON.stringify({
            code: newSubCode.trim().toUpperCase(),
            name: newSubName.trim(),
            sectionId: Number(newSubSectionId),
            semesterId: Number(newSubSemesterId),
            credits: Number(newSubCredits) || 4,
            defaultClassroomId: classroomId ? Number(classroomId) : null,
            scheduleSlot: newSubScheduleSlot.trim() || null,
          }),
        }
      );

      setAssignments((prev) => [...prev, res.assignment]);
      setSelectedAssignmentId(String(res.assignment.id));
      setShowAddSubject(false);
      setNewSubCode('');
      setNewSubName('');
      setNewSubScheduleSlot('');
      setError(null);
      setNotice(
        `Subject "${res.assignment.subjectCode} — ${res.assignment.subjectName}" added to the Subject & Section dropdown.`
      );
    } catch (err) {
      setSubjectError(
        err instanceof Error ? err.message : 'Failed to add new subject.'
      );
    } finally {
      setCreatingSubject(false);
    }
  };

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    const assignment = assignments.find(
      (a) => String(a.id) === selectedAssignmentId
    );
    if (!assignment) {
      setError('Please select a subject or add a new subject first.');
      return;
    }
    if (!classroomId) {
      setError('Please select a classroom.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch<{ session: { id: number } }>(
        '/api/teacher/sessions/start',
        {
          method: 'POST',
          body: JSON.stringify({
            subjectId: assignment.subjectId,
            sectionId: assignment.sectionId,
            classroomId: Number(classroomId),
            geofenceRadiusMeters: Number(geofenceRadiusMeters) || 60,
            durationMinutes: Number(durationMinutes),
            qrRotationSeconds: Number(qrRotationSeconds),
          }),
        }
      );
      navigate(`/teacher/session/${res.session.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start session.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Start Attendance Session"
      subtitle="Generate a time-bound, geofenced, rotating QR session for your classroom"
    >
      <div className="max-w-2xl bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800">
            {error}
          </div>
        )}

        {notice && (
          <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
            <span>{notice}</span>
          </div>
        )}

        {loading ? (
          <div className="h-64 bg-slate-50 border border-slate-200 rounded-lg animate-pulse" />
        ) : (
          <form onSubmit={handleStart} className="space-y-5">
            {/* Subject & Section + Inline New Subject Creator */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Subject & Section
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddSubject((prev) => !prev);
                    setSubjectError(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B2545] hover:underline"
                >
                  {showAddSubject ? (
                    <>
                      <X className="w-3.5 h-3.5" />
                      <span>Close New Subject Form</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add New Subject</span>
                    </>
                  )}
                </button>
              </div>

              <select
                required
                value={selectedAssignmentId}
                onChange={(e) => handleAssignmentChange(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
              >
                {assignments.length === 0 ? (
                  <option value="">
                    No subjects yet — add a new subject below
                  </option>
                ) : (
                  assignments.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.subjectCode} — {a.subjectName} (Section {a.sectionName})
                    </option>
                  ))
                )}
              </select>

              {showAddSubject && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-bold text-slate-900">
                      Add Brand-New Subject to Dropdown
                    </div>
                    <span className="text-[11px] text-slate-500">
                      Saved immediately to your courses
                    </span>
                  </div>

                  {subjectError && (
                    <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                      {subjectError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Subject Code
                      </label>
                      <input
                        type="text"
                        value={newSubCode}
                        onChange={(e) =>
                          setNewSubCode(e.target.value.toUpperCase())
                        }
                        placeholder="e.g. CS-401"
                        className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Subject Name
                      </label>
                      <input
                        type="text"
                        value={newSubName}
                        onChange={(e) => setNewSubName(e.target.value)}
                        placeholder="e.g. Cloud Computing & Distributed Systems"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Section
                      </label>
                      <select
                        value={newSubSectionId}
                        onChange={(e) => setNewSubSectionId(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                      >
                        {sections.map((s) => (
                          <option key={s.id} value={s.id}>
                            Section {s.name} ({s.programCode})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Semester
                      </label>
                      <select
                        value={newSubSemesterId}
                        onChange={(e) => setNewSubSemesterId(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                      >
                        {semesters.map((sem) => (
                          <option key={sem.id} value={sem.id}>
                            {sem.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Credits
                      </label>
                      <select
                        value={newSubCredits}
                        onChange={(e) => setNewSubCredits(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                      >
                        {[1, 2, 3, 4, 5, 6].map((c) => (
                          <option key={c} value={c}>
                            {c} {c === 1 ? 'Credit' : 'Credits'}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Schedule Slot (Optional)
                    </label>
                    <input
                      type="text"
                      value={newSubScheduleSlot}
                      onChange={(e) => setNewSubScheduleSlot(e.target.value)}
                      placeholder="e.g. Mon / Wed · 10:00 AM - 11:00 AM"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddSubject(false);
                        setSubjectError(null);
                      }}
                      className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={creatingSubject}
                      onClick={handleCreateSubject}
                      className="px-4 py-2 rounded-lg bg-[#0B2545] text-white text-xs font-semibold hover:bg-[#13315C] disabled:opacity-60 inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>
                        {creatingSubject
                          ? 'Adding Subject...'
                          : 'Save Subject & Select'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Separate Dropdowns for Classroom and Active Geofence */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Classroom
                </label>
                <select
                  required
                  value={classroomId}
                  onChange={(e) => handleClassroomChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                >
                  {classrooms.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Active Geofence
                </label>
                <select
                  required
                  value={geofenceRadiusMeters}
                  onChange={(e) => setGeofenceRadiusMeters(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                >
                  {geofenceOptions.map((opt) => (
                    <option key={opt.meters} value={opt.meters}>
                      {opt.label}
                      {selectedClassroom?.radiusMeters === opt.meters &&
                      !opt.label.includes('Classroom Default')
                        ? ' (Room Default)'
                        : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Session Duration (Minutes)
                </label>
                <select
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                >
                  <option value="5">5 Minutes</option>
                  <option value="10">10 Minutes (Standard)</option>
                  <option value="15">15 Minutes</option>
                  <option value="30">30 Minutes</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Dynamic QR Rotation Interval
                </label>
                <select
                  value={qrRotationSeconds}
                  onChange={(e) => setQrRotationSeconds(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                >
                  <option value="15">Every 15 seconds (High Security)</option>
                  <option value="20">Every 20 seconds (Recommended)</option>
                  <option value="30">Every 30 seconds</option>
                </select>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={submitting || !selectedAssignmentId}
                className="w-full py-3 px-5 rounded-lg bg-[#0B2545] text-white text-sm font-semibold hover:bg-[#13315C] disabled:opacity-60 inline-flex items-center justify-center gap-2"
              >
                <Play className="w-4 h-4" />
                <span>
                  {submitting
                    ? 'Initializing Cryptographic Session...'
                    : 'Launch Session & Display Dynamic QR'}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </AppShell>
  );
};
