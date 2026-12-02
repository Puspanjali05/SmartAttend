import React, { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ExternalLink,
  Mail,
  MailCheck,
  RefreshCw,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { OutrLogo } from '../../components/OutrLogo';

interface ForgotPasswordResponse {
  message: string;
  deliveryMode?: 'smtp' | 'ethereal' | 'sandbox';
  previewEmailUrl?: string | null;
  previewResetPath?: string;
  previewResetUrl?: string;
}

export const ForgotPasswordPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const queryToken = searchParams.get('token');

  const [step, setStep] = useState<'request' | 'sent'>('request');
  const [email, setEmail] = useState('');
  const [responseMeta, setResponseMeta] = useState<ForgotPasswordResponse | null>(
    null
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (queryToken) {
    return (
      <Navigate
        to={`/reset-password?token=${encodeURIComponent(queryToken)}`}
        replace
      />
    );
  }

  const dispatchRecoveryLink = async () => {
    setError(null);
    const trimmedEmail = email.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      setError('Please enter a valid registered email address.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<ForgotPasswordResponse>(
        '/api/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ email: trimmedEmail }),
        }
      );
      setResponseMeta(res);
      setStep('sent');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to send recovery email. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    await dispatchRecoveryLink();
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
          {step === 'request' && (
            <>
              <h2 className="font-display text-xl font-bold text-slate-900">
                Forgot Password
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Enter your registered email address and we will send you a secure 15-minute recovery link to reset your password.
              </p>

              {error && (
                <div
                  role="alert"
                  className="mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800"
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleRequest} noValidate className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="recovery-email"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Registered Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="recovery-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Enter your registered email id"
                      className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#0B2545] text-white text-sm font-semibold hover:bg-[#13315C] disabled:opacity-60 transition-colors"
                >
                  {loading ? 'Sending Recovery Link...' : 'Send Recovery Link'}
                </button>
              </form>
            </>
          )}

          {step === 'sent' && (
            <>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                  <MailCheck className="w-5 h-5 text-emerald-700" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    Check Your Email
                  </h2>
                  <p className="text-xs text-slate-500">
                    Verification link valid for 15 minutes
                  </p>
                </div>
              </div>

              <p className="text-sm text-slate-600 mt-4 leading-relaxed">
                {responseMeta?.message ||
                  'If an account is registered with this email address, a secure password recovery link has been sent.'}
              </p>
              <p className="text-xs text-slate-500 mt-2">
                Target email: <span className="font-semibold text-slate-800">{email.trim()}</span>
              </p>

              {error && (
                <div
                  role="alert"
                  className="mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800"
                >
                  {error}
                </div>
              )}

              {(responseMeta?.previewResetPath || responseMeta?.previewEmailUrl) && (
                <div className="mt-5 p-4 rounded-lg bg-amber-50 border border-amber-200 space-y-2.5">
                  <div className="text-xs font-bold text-amber-900">
                    Preview Mode Email Dispatch ({responseMeta.deliveryMode === 'ethereal' ? 'Ethereal Test Inbox' : 'Local Sandbox'})
                  </div>
                  <p className="text-xs text-amber-800 leading-relaxed">
                    No production SMTP server is configured in this environment. Use the generated verification link below to complete the email recovery flow:
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {responseMeta.previewResetPath && (
                      <Link
                        to={responseMeta.previewResetPath}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B2545] text-white text-xs font-semibold hover:bg-[#13315C] transition-colors"
                      >
                        <span>Open Recovery Link</span>
                      </Link>
                    )}
                    {responseMeta.previewEmailUrl && (
                      <a
                        href={responseMeta.previewEmailUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-amber-300 text-amber-900 text-xs font-semibold hover:bg-amber-100/60 transition-colors"
                      >
                        <span>View Sent Email</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={loading}
                  onClick={dispatchRecoveryLink}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>{loading ? 'Resending...' : 'Resend Link'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep('request');
                    setResponseMeta(null);
                    setError(null);
                  }}
                  className="text-xs font-semibold text-[#0B2545] hover:underline"
                >
                  Use a different email
                </button>
              </div>
            </>
          )}

          <div className="mt-6 pt-4 border-t border-slate-200 text-center">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B2545] hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Sign In</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
