import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, BookOpen, Eye, EyeOff, GraduationCap, UserPlus } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { OutrLogo } from '../../components/OutrLogo';
import {
  AcademicSelectionErrors,
  AcademicSelectionValue,
  CascadingAcademicSelect,
} from '../../components/CascadingAcademicSelect';
import { DEFAULT_ACADEMIC_EXAMPLE } from '../../config/academicCatalog';

export const RegisterPage: React.FC = () => {
  const {
    metadata,
    metadataLoading,
    metadataError,
    refreshMetadata,
    registerStudent,
  } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [registrationNo, setRegistrationNo] = useState('');
  const [phone, setPhone] = useState('');
  const [batchYear, setBatchYear] = useState('2023');
  const [academic, setAcademic] = useState<AcademicSelectionValue>({
    schoolId: '',
    degreeId: '',
    courseId: '',
    semesterId: '',
  });
  const [academicErrors, setAcademicErrors] = useState<AcademicSelectionErrors>({});
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const didInitDefaultsRef = useRef(false);

  useEffect(() => {
    if (!metadata || didInitDefaultsRef.current) return;

    const defaultSchool = metadata.schools?.find(
      (s) => s.code === DEFAULT_ACADEMIC_EXAMPLE.schoolCode
    );
    const defaultDegree = metadata.degrees?.find(
      (d) => d.code === DEFAULT_ACADEMIC_EXAMPLE.degreeCode
    );
    const defaultCourse = metadata.courses?.find(
      (c) =>
        c.code === DEFAULT_ACADEMIC_EXAMPLE.courseCode &&
        c.schoolId === defaultSchool?.id &&
        c.degreeId === defaultDegree?.id
    );
    const defaultSemester = metadata.semesters?.find(
      (sem) => sem.number === DEFAULT_ACADEMIC_EXAMPLE.semesterNumber
    );

    if (defaultSchool && defaultDegree && defaultCourse && defaultSemester) {
      setAcademic({
        schoolId: String(defaultSchool.id),
        degreeId: String(defaultDegree.id),
        courseId: String(defaultCourse.id),
        semesterId: String(defaultSemester.id),
      });
    }

    didInitDefaultsRef.current = true;
  }, [metadata]);

  const handleAcademicChange = (next: AcademicSelectionValue) => {
    setAcademic(next);
    setAcademicErrors((prev) => ({
      schoolId: next.schoolId ? undefined : prev.schoolId,
      degreeId: next.degreeId ? undefined : prev.degreeId,
      courseId: next.courseId ? undefined : prev.courseId,
      semesterId: next.semesterId ? undefined : prev.semesterId,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!metadata || metadataLoading || metadataError) {
      setError('University registration options are not ready. Please try again shortly.');
      return;
    }

    if (!fullName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!registrationNo.trim()) {
      setError('Please enter your OUTR registration number.');
      return;
    }

    const admissionYear = Number(batchYear);
    if (!Number.isInteger(admissionYear) || admissionYear < 2018 || admissionYear > 2030) {
      setError('Please enter a valid admission year between 2018 and 2030.');
      return;
    }

    const nextAcademicErrors: AcademicSelectionErrors = {};
    if (!academic.schoolId) {
      nextAcademicErrors.schoolId = 'Please select your School / Department.';
    }
    if (!academic.degreeId) {
      nextAcademicErrors.degreeId = 'Please select your Degree / Programme Type.';
    }
    if (!academic.courseId) {
      nextAcademicErrors.courseId = 'Please select your Branch / Course.';
    }
    if (!academic.semesterId) {
      nextAcademicErrors.semesterId = 'Please select your Semester.';
    }
    setAcademicErrors(nextAcademicErrors);

    if (Object.keys(nextAcademicErrors).length > 0) {
      setError('Please complete all Academic Information fields.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setError('Please enter a valid email address.');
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
      await registerStudent({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        registrationNo: registrationNo.trim(),
        school_id: Number(academic.schoolId),
        degree_id: Number(academic.degreeId),
        course_id: Number(academic.courseId),
        semester_id: Number(academic.semesterId),
        schoolId: Number(academic.schoolId),
        degreeId: Number(academic.degreeId),
        courseId: Number(academic.courseId),
        semesterId: Number(academic.semesterId),
        phone: phone.trim(),
        batchYear: admissionYear,
      });
      navigate('/student/profile');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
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
                SmartAttend Student Enrollment Portal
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
            <div className="flex items-center justify-center gap-2 py-3.5 px-4 text-sm font-semibold bg-white text-[#0B2545] border-b-2 border-[#0B2545]">
              <GraduationCap className="w-4 h-4 text-[#0B2545] shrink-0" />
              <span>Student Registration</span>
            </div>
            <Link
              to="/register/faculty"
              className="flex items-center justify-center gap-2 py-3.5 px-4 text-sm font-semibold text-slate-500 border-b-2 border-transparent hover:text-slate-800 hover:bg-slate-100/60 transition-colors"
            >
              <BookOpen className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Faculty Registration</span>
            </Link>
          </div>

          <div className="p-6 sm:p-8">
            <h2 className="font-display text-xl font-bold text-slate-900">
              Student Registration
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Register your official OUTR academic profile. After registration, you will enroll your facial reference descriptor with explicit biometric consent.
            </p>

          {metadataError && (
            <div
              role="alert"
              className="mt-5 flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-900"
            >
              <span>
                University registration options could not be loaded. {metadataError}
              </span>
              <button
                type="button"
                onClick={() => void refreshMetadata()}
                disabled={metadataLoading}
                className="font-semibold underline underline-offset-2 disabled:opacity-60"
              >
                {metadataLoading ? 'Retrying…' : 'Retry'}
              </button>
            </div>
          )}

          {!metadata && metadataLoading && (
            <p role="status" className="mt-5 text-sm text-slate-600">
              Loading university registration options…
            </p>
          )}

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
                htmlFor="fullName"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Full Name (as on University ID)
              </label>
              <input
                id="fullName"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Subham Mohanty"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
              />
            </div>

            <div>
              <label
                htmlFor="email"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Email Address
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. name@gmail.com or 2301105099@outr.ac.in"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
              />
            </div>

            <div>
              <label
                htmlFor="phone"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Phone Number
              </label>
              <input
                id="phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98610 00000"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
              />
            </div>

            <div>
              <label
                htmlFor="registrationNo"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                OUTR Registration Number
              </label>
              <input
                id="registrationNo"
                type="text"
                required
                value={registrationNo}
                onChange={(e) => setRegistrationNo(e.target.value)}
                placeholder="e.g. 2301105099"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
              />
            </div>

            <div>
              <label
                htmlFor="batchYear"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Admission Year
              </label>
              <input
                id="batchYear"
                type="number"
                required
                min={2018}
                max={2030}
                value={batchYear}
                onChange={(e) => setBatchYear(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
              />
            </div>

            {/* Academic Information Cascading Dropdowns */}
            <CascadingAcademicSelect
              schools={metadata?.schools || []}
              degrees={metadata?.degrees || []}
              courses={metadata?.courses || []}
              semesters={metadata?.semesters || []}
              value={academic}
              onChange={handleAcademicChange}
              errors={academicErrors}
            />

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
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
                htmlFor="confirmPassword"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Confirm Password
              </label>
              <div className="relative">
                <input
                  id="confirmPassword"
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
                disabled={
                  submitting || metadataLoading || Boolean(metadataError) || !metadata
                }
                className="w-full py-2.5 px-4 rounded-lg bg-[#0B2545] text-white text-sm font-semibold hover:bg-[#13315C] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2"
              >
                <UserPlus className="w-4 h-4" />
                <span>
                  {submitting
                    ? 'Creating Student Profile...'
                    : metadataLoading
                      ? 'Loading Registration Options...'
                      : 'Register Student Account'}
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
