import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, BookOpen, Eye, EyeOff, GraduationCap, UserPlus } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { OutrLogo } from '../../components/OutrLogo';
import { SelectField, SelectOption } from '../../components/SelectField';

const DESIGNATION_OPTIONS: SelectOption[] = [
  { value: 'Professor', label: 'Professor' },
  { value: 'Associate Professor', label: 'Associate Professor' },
  { value: 'Assistant Professor', label: 'Assistant Professor' },
  { value: 'Lecturer', label: 'Lecturer' },
  { value: 'Visiting Faculty', label: 'Visiting Faculty' },
];

export const FacultyRegisterPage: React.FC = () => {
  const { metadata, registerFaculty } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [schoolId, setSchoolId] = useState('');
  const [designation, setDesignation] = useState('Assistant Professor');
  const [officeRoom, setOfficeRoom] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [schoolError, setSchoolError] = useState<string | undefined>(undefined);

  const schoolOptions = useMemo<SelectOption[]>(() => {
    const list = metadata?.schools || [];
    return [...list]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((s) => ({ value: String(s.id), label: s.name }));
  }, [metadata?.schools]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim()) {
      setError('Please enter your full name.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    if (!schoolId) {
      setSchoolError('Please select your School / Department.');
      setError('Please select your School / Department.');
      return;
    }
    setSchoolError(undefined);

    if (!designation) {
      setError('Please select your academic designation.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      await registerFaculty({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        schoolId: Number(schoolId),
        school_id: Number(schoolId),
        designation,
        phone: phone.trim(),
        officeRoom: officeRoom.trim(),
      });
      navigate('/teacher');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Faculty registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <OutrLogo size="md" />
            <div>
              <h1 className="font-display text-lg font-bold text-slate-900">
                Odisha University of Technology and Research, Bhubaneswar
              </h1>
              <p className="text-xs text-slate-500">
                SmartAttend Faculty Enrollment Portal
              </p>
            </div>
          </div>
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B2545] hover:underline whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Sign In</span>
          </Link>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* Student / Faculty Registration Switcher */}
          <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50/70">
            <Link
              to="/register"
              className="flex items-center justify-center gap-2 py-3.5 px-4 text-sm font-semibold text-slate-500 border-b-2 border-transparent hover:text-slate-800 hover:bg-slate-100/60 transition-colors"
            >
              <GraduationCap className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Student Registration</span>
            </Link>
            <div className="flex items-center justify-center gap-2 py-3.5 px-4 text-sm font-semibold bg-white text-[#0B2545] border-b-2 border-[#0B2545]">
              <BookOpen className="w-4 h-4 text-[#0B2545] shrink-0" />
              <span>Faculty Registration</span>
            </div>
          </div>

          <div className="p-6 sm:p-8">
            <h2 className="font-display text-xl font-bold text-slate-900">
              Faculty Registration
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Create your OUTR faculty account to manage attendance sessions, live QR check-ins, and academic reports.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-5 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800"
              >
                {error}
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              noValidate
              className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4"
            >
              <div className="sm:col-span-2">
                <label
                  htmlFor="facultyFullName"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Full Name (with Title)
                </label>
                <input
                  id="facultyFullName"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Dr. Ananya Patnaik"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                />
              </div>

              <div>
                <label
                  htmlFor="facultyEmail"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Email Address
                </label>
                <input
                  id="facultyEmail"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. name@gmail.com or faculty@outr.ac.in"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                />
              </div>

              <div>
                <label
                  htmlFor="facultyPhone"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Phone Number
                </label>
                <input
                  id="facultyPhone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98610 00000"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                />
              </div>

              <div className="sm:col-span-2">
                <SelectField
                  id="facultySchoolId"
                  label="School / Department"
                  value={schoolId}
                  options={schoolOptions}
                  placeholder="Select School / Department"
                  required
                  error={schoolError}
                  onChange={(val) => {
                    setSchoolId(val);
                    if (val) setSchoolError(undefined);
                  }}
                />
              </div>

              <div>
                <SelectField
                  id="facultyDesignation"
                  label="Designation"
                  value={designation}
                  options={DESIGNATION_OPTIONS}
                  placeholder="Select Designation"
                  required
                  onChange={setDesignation}
                />
              </div>

              <div>
                <label
                  htmlFor="facultyOfficeRoom"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Office / Cabin Room (Optional)
                </label>
                <input
                  id="facultyOfficeRoom"
                  type="text"
                  value={officeRoom}
                  onChange={(e) => setOfficeRoom(e.target.value)}
                  placeholder="e.g. Block C, Room 204"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                />
              </div>

              <div>
                <label
                  htmlFor="facultyPassword"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="facultyPassword"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="facultyConfirmPassword"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <input
                    id="facultyConfirmPassword"
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                  />
                  <button
                    type="button"
                    aria-label={
                      showConfirmPassword
                        ? 'Hide confirm password'
                        : 'Show confirm password'
                    }
                    aria-pressed={showConfirmPassword}
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="sm:col-span-2 pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#0B2545] text-white text-sm font-semibold hover:bg-[#13315C] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'Creating Faculty Profile...'
                      : 'Register Faculty Account'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
