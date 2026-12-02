import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Eye,
  EyeOff,
  GraduationCap,
  Hash,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { UserRole, useAuth } from '../../contexts/AuthContext';
import { OutrLogo } from '../../components/OutrLogo';

interface RoleOption {
  role: UserRole;
  label: string;
  description: string;
  identifierLabel: string;
  placeholder: string;
  submitLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ROLE_OPTIONS: RoleOption[] = [
  {
    role: 'STUDENT',
    label: 'Student',
    description: 'Sign in with your OUTR registration number or Google Workspace.',
    identifierLabel: 'Registration Number',
    placeholder: 'Enter your registration number',
    submitLabel: 'Sign In as Student',
    icon: GraduationCap,
  },
  {
    role: 'TEACHER',
    label: 'Faculty',
    description: 'Sign in with your OUTR faculty email to manage sessions.',
    identifierLabel: 'Faculty Email',
    placeholder: 'Enter your email id',
    submitLabel: 'Sign In as Faculty',
    icon: BookOpen,
  },
  {
    role: 'ADMIN',
    label: 'Admin',
    description: 'University administration access for academic governance & security audits.',
    identifierLabel: 'Administrator Email',
    placeholder: 'e.g. admin@outr.ac.in',
    submitLabel: 'Sign In as Admin',
    icon: ShieldCheck,
  },
];

export const LoginPage: React.FC = () => {
  const { loginWithCredentials, loginWithGoogle } = useAuth();
  const navigate = useNavigate();

  const [selectedRole, setSelectedRole] = useState<UserRole>('STUDENT');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeConfig =
    ROLE_OPTIONS.find((item) => item.role === selectedRole) || ROLE_OPTIONS[0];

  const redirectForRole = (role: string) => {
    if (role === 'ADMIN') navigate('/admin');
    else if (role === 'TEACHER') navigate('/teacher');
    else navigate('/student');
  };

  const handleRoleSwitch = (role: UserRole) => {
    setSelectedRole(role);
    setIdentifier('');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedIdentifier = identifier.trim();
    if (selectedRole === 'STUDENT' && trimmedIdentifier.includes('@')) {
      setError('Please enter your registration number (email is not required).');
      return;
    }
    if (selectedRole !== 'STUDENT' && !trimmedIdentifier.includes('@')) {
      setError('Please enter a valid email ID.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await loginWithCredentials(trimmedIdentifier, password, selectedRole);
      redirectForRole(user.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const user = await loginWithGoogle();
      redirectForRole(user.role);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-xl w-full mx-auto">
        {/* Institutional Banner */}
        <div className="flex items-center gap-4 mb-8">
          <OutrLogo size="lg" />
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
              Odisha University of Technology and Research, Bhubaneswar
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              SmartAttend · Multi-Factor Academic Attendance & Anti-Proxy Platform
            </p>
          </div>
        </div>

        {/* Sign-In Card */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* 3-Role Switcher */}
          <div
            role="tablist"
            aria-label="Select account role"
            className="grid grid-cols-3 border-b border-slate-200 bg-slate-50/70"
          >
            {ROLE_OPTIONS.map((option) => {
              const Icon = option.icon;
              const isSelected = selectedRole === option.role;
              return (
                <button
                  key={option.role}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleRoleSwitch(option.role)}
                  className={`flex items-center justify-center gap-2 py-3.5 px-3 text-sm font-semibold transition-colors border-b-2 ${
                    isSelected
                      ? 'bg-white text-[#0B2545] border-[#0B2545]'
                      : 'text-slate-500 border-transparent hover:text-slate-800 hover:bg-slate-100/60'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isSelected ? 'text-[#0B2545]' : 'text-slate-400'
                    }`}
                  />
                  <span>{option.label}</span>
                </button>
              );
            })}
          </div>

          <div className="p-8 sm:p-10">
            <h2 className="font-display text-xl font-bold text-slate-900">
              {activeConfig.label} Sign In
            </h2>
            <p className="text-sm text-slate-500 mt-1">{activeConfig.description}</p>

            {error && (
              <div
                role="alert"
                className="mt-5 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="identifier"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  {activeConfig.identifierLabel}
                </label>
                <div className="relative">
                  {selectedRole === 'STUDENT' ? (
                    <Hash className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  ) : (
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  )}
                  <input
                    id="identifier"
                    type={selectedRole === 'STUDENT' ? 'text' : 'email'}
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={activeConfig.placeholder}
                    className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="password"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Password
                  </label>
                  <Link
                    to="/forgot-password"
                    className="text-xs font-medium text-[#0B2545] hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full pl-10 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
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

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-lg bg-[#0B2545] text-white text-sm font-semibold hover:bg-[#13315C] disabled:opacity-60 transition-colors"
              >
                {submitting ? 'Authenticating...' : activeConfig.submitLabel}
              </button>
            </form>

            {selectedRole === 'STUDENT' ? (
              <>
                <div className="my-5 flex items-center gap-3">
                  <div className="flex-1 h-px bg-slate-200" />
                  <span className="text-xs text-slate-400">or</span>
                  <div className="flex-1 h-px bg-slate-200" />
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleGoogleSignIn}
                  className="w-full py-2.5 px-4 rounded-lg border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 transition-colors flex items-center justify-center gap-2.5"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>Sign in with Google Workspace</span>
                </button>

                <div className="mt-6 text-sm text-slate-600 text-center">
                  New student at OUTR?{' '}
                  <Link
                    to="/register"
                    className="font-semibold text-[#0B2545] hover:underline"
                  >
                    Register Student Account
                  </Link>
                </div>
              </>
            ) : selectedRole === 'TEACHER' ? (
              <div className="mt-6 pt-5 border-t border-slate-100 text-sm text-slate-600 text-center">
                New faculty at OUTR?{' '}
                <Link
                  to="/register/faculty"
                  className="font-semibold text-[#0B2545] hover:underline"
                >
                  Register Faculty Account
                </Link>
              </div>
            ) : (
              <div className="mt-6 pt-5 border-t border-slate-100 text-xs text-slate-500 text-center">
                Authorized OUTR administrative personnel only.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
