import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { OutrLogo } from '../../components/OutrLogo';

interface VerifyTokenResponse {
  valid: boolean;
  emailMasked?: string;
  fullName?: string;
  expiresAt?: string;
  error?: string;
}

export const ResetPasswordPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = (searchParams.get('token') || '').trim();

  const [verifying, setVerifying] = useState(true);
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [tokenError, setTokenError] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    if (!token) {
      setTokenError('No password recovery token was provided in this link.');
      setVerifying(false);
      return;
    }

    (async () => {
      try {
        const res = await apiFetch<VerifyTokenResponse>(
          `/api/auth/verify-reset-token?token=${encodeURIComponent(token)}`
        );
        if (!active) return;
        if (res.valid) {
          setVerifiedEmail(res.emailMasked || null);
        } else {
          setTokenError(
            res.error || 'This password recovery link is invalid or has expired.'
          );
        }
      } catch (err) {
        if (!active) return;
        setTokenError(
          err instanceof Error
            ? err.message
            : 'This password recovery link is invalid or has expired.'
        );
      } finally {
        if (active) setVerifying(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [token]);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (newPassword.length < 6) {
      setSubmitError('Password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setSubmitError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          resetToken: token,
          newPassword,
        }),
      });
      setDone(true);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to reset password.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-10 px-4">
      <div className="max-w-md w-full mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <OutrLogo size="md" />
          <div>
            <h1 className="font-display text-base font-bold text-slate-900">
              Odisha University of Technology and Research
            </h1>
            <p className="text-xs text-slate-500">SmartAttend Account Recovery</p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          {verifying && (
            <div className="py-8 text-center space-y-3">
              <div className="w-8 h-8 border-2 border-[#0B2545] border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-sm text-slate-600">
                Verifying secure recovery link...
              </p>
            </div>
          )}

          {!verifying && tokenError && (
            <div className="py-4 text-center">
              <div className="w-11 h-11 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-5 h-5 text-rose-700" />
              </div>
              <h2 className="font-display text-lg font-bold text-slate-900 mt-3">
                Recovery Link Expired or Invalid
              </h2>
              <p className="text-sm text-slate-500 mt-1.5">{tokenError}</p>
              <Link
                to="/forgot-password"
                className="mt-5 inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#0B2545] text-white text-sm font-semibold hover:bg-[#13315C] transition-colors"
              >
                Request a New Recovery Link
              </Link>
            </div>
          )}

          {!verifying && !tokenError && !done && (
            <>
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 mb-4">
                <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-700" />
                <span>
                  Email verified{verifiedEmail ? ` for ${verifiedEmail}` : ''}
                </span>
              </div>

              <h2 className="font-display text-xl font-bold text-slate-900">
                Set New Password
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Choose a strong password for your SmartAttend account.
              </p>

              {submitError && (
                <div
                  role="alert"
                  className="mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800"
                >
                  {submitError}
                </div>
              )}

              <form onSubmit={handleReset} noValidate className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="new-password"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    New Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="new-password"
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full pl-10 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                    />
                    <button
                      type="button"
                      aria-label={
                        showNewPassword ? 'Hide password' : 'Show password'
                      }
                      onClick={() => setShowNewPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showNewPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="confirm-new-password"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="confirm-new-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full pl-10 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                    />
                    <button
                      type="button"
                      aria-label={
                        showConfirmPassword ? 'Hide password' : 'Show password'
                      }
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

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#0B2545] text-white text-sm font-semibold hover:bg-[#13315C] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>{submitting ? 'Updating Password...' : 'Reset Password'}</span>
                </button>
              </form>
            </>
          )}

          {!verifying && done && (
            <div className="text-center py-4">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
              <h2 className="font-display text-lg font-bold text-slate-900 mt-3">
                Password Updated
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Your SmartAttend credentials have been updated. You can now sign in with your new password.
              </p>
              <Link
                to="/login"
                className="mt-5 inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#0B2545] text-white text-sm font-semibold hover:bg-[#13315C]"
              >
                Return to Sign In
              </Link>
            </div>
          )}

          {!done && (
            <div className="mt-6 pt-4 border-t border-slate-200 text-center">
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B2545] hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Sign In</span>
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
