import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Lock,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import {
  LivenessDetection,
  LivenessVerificationResult,
} from '../../components/LivenessDetection';
import { OutrLogo } from '../../components/OutrLogo';
import { useAuth } from '../../contexts/AuthContext';
import { apiFetch } from '../../lib/api';
import {
  analyzeVideoFrame,
  averageDescriptors,
  cosineSimilarityVectors,
} from '../../lib/faceVision';

interface EnrollmentInfo {
  id: number;
  templateHash: string;
  consentTimestamp: string;
  retentionDays: number;
  enrolledAt: string;
}

type OnboardingStep = 1 | 2 | 3 | 4;

const ONBOARDING_STEPS: Array<{ step: OnboardingStep; title: string }> = [
  { step: 1, title: 'Privacy & Consent' },
  { step: 2, title: 'Liveness Check' },
  { step: 3, title: 'Face Capture' },
  { step: 4, title: 'Review & Save' },
];

const SAMPLE_PROMPTS = [
  'Sample 1: Look straight at the camera with neutral expression',
  'Sample 2: Hold steady under even lighting',
  'Sample 3: Final alignment confirmation sample',
];

const MIN_SAMPLE_CONSISTENCY = 0.72;

export const StudentProfileBiometrics: React.FC = () => {
  const { user, refreshProfile } = useAuth();
  const [enrollment, setEnrollment] = useState<EnrollmentInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const [activeToolTab, setActiveToolTab] = useState<'enroll' | 'liveness'>('enroll');
  const [livenessTestResult, setLivenessTestResult] =
    useState<LivenessVerificationResult | null>(null);

  // Guided 4-step secure biometric onboarding state
  const [isReenrolling, setIsReenrolling] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState<OnboardingStep>(1);
  const [consentChecked, setConsentChecked] = useState(false);
  const [onboardingLiveness, setOnboardingLiveness] =
    useState<LivenessVerificationResult | null>(null);

  // Camera & multi-sample capture state (Step 3)
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [faceDetected, setFaceDetected] = useState(false);
  const [skinCoveragePct, setSkinCoveragePct] = useState(0);
  const [capturedSamples, setCapturedSamples] = useState<number[][]>([]);
  const [sampleConsistencyPct, setSampleConsistencyPct] = useState<number | null>(
    null
  );

  // Persistence & delete confirmation state
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const latestDescriptorRef = useRef<number[] | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setFaceDetected(false);
    setSkinCoveragePct(0);
  };

  useEffect(() => {
    apiFetch<{ enrollment: EnrollmentInfo | null }>('/api/student/face-enrollment')
      .then((res) => setEnrollment(res.enrollment))
      .catch(() => {})
      .finally(() => setLoading(false));

    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  useEffect(() => {
    if (!cameraActive || onboardingStep !== 3 || activeToolTab !== 'enroll') return;
    let rafId = 0;
    let active = true;

    const tick = () => {
      if (!active) return;
      if (videoRef.current && canvasRef.current && videoRef.current.readyState >= 2) {
        const res = analyzeVideoFrame(videoRef.current, canvasRef.current);
        setFaceDetected(res.faceDetected);
        setSkinCoveragePct(Math.round(res.skinCoverage * 100));
        latestDescriptorRef.current = res.descriptor;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => {
      active = false;
      cancelAnimationFrame(rafId);
    };
  }, [cameraActive, onboardingStep, activeToolTab]);

  const startCamera = async () => {
    setCameraError(null);
    setFeedback(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError(
        'Camera permission denied or no camera device detected. Please allow camera access in browser settings.'
      );
    }
  };

  const resetOnboardingWizard = (keepConsent = false) => {
    stopCamera();
    setOnboardingStep(1);
    if (!keepConsent) setConsentChecked(false);
    setOnboardingLiveness(null);
    setCapturedSamples([]);
    setSampleConsistencyPct(null);
    setCameraError(null);
    setFeedback(null);
  };

  const startReenrollment = () => {
    resetOnboardingWizard(false);
    setIsReenrolling(true);
    setActiveToolTab('enroll');
  };

  const cancelReenrollment = () => {
    stopCamera();
    setIsReenrolling(false);
    resetOnboardingWizard(false);
  };

  const handleConsentContinue = () => {
    if (!consentChecked) {
      setFeedback({
        type: 'error',
        message: 'Please review and accept the biometric privacy notice to continue.',
      });
      return;
    }
    setFeedback(null);
    setOnboardingStep(2);
  };

  const handleLivenessVerified = (result: LivenessVerificationResult) => {
    setOnboardingLiveness(result);
    setFeedback(null);
    setOnboardingStep(3);
  };

  const captureSample = () => {
    if (!faceDetected || !latestDescriptorRef.current) {
      setFeedback({
        type: 'error',
        message:
          'Center your face clearly inside the alignment guide under even lighting before capturing.',
      });
      return;
    }

    const candidate = latestDescriptorRef.current;

    // Enforce consistency against the anchor sample so blurred/different frames cannot corrupt the template
    if (capturedSamples.length > 0) {
      const sim = cosineSimilarityVectors(capturedSamples[0], candidate);
      if (sim < MIN_SAMPLE_CONSISTENCY) {
        setFeedback({
          type: 'error',
          message: `Sample deviated too far from your anchor pose (${Math.round(sim * 100)}% match). Hold steady inside the oval and retry.`,
        });
        return;
      }
    }

    const nextSamples = [...capturedSamples, candidate];
    setCapturedSamples(nextSamples);
    setFeedback(null);

    if (nextSamples.length >= 3) {
      const sims = [
        cosineSimilarityVectors(nextSamples[0], nextSamples[1]),
        cosineSimilarityVectors(nextSamples[0], nextSamples[2]),
        cosineSimilarityVectors(nextSamples[1], nextSamples[2]),
      ];
      const meanSim = sims.reduce((acc, s) => acc + s, 0) / sims.length;
      setSampleConsistencyPct(Math.round(meanSim * 100));
      stopCamera();
      setOnboardingStep(4);
    }
  };

  const handleEnrollSubmit = async () => {
    if (!consentChecked || !onboardingLiveness || capturedSamples.length < 3) {
      setFeedback({
        type: 'error',
        message:
          'Complete consent, liveness verification, and all 3 facial samples before saving.',
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const avgDescriptor = averageDescriptors(capturedSamples);
      const res = await apiFetch<{ enrollment: EnrollmentInfo }>(
        '/api/student/face-enrollment',
        {
          method: 'POST',
          body: JSON.stringify({
            descriptor: avgDescriptor,
            consentGiven: true,
            livenessVerified: true,
            livenessSummary: {
              completedSteps: onboardingLiveness.completedSteps,
              durationMs: onboardingLiveness.durationMs,
            },
          }),
        }
      );
      setEnrollment(res.enrollment);
      setIsReenrolling(false);
      resetOnboardingWizard(false);
      await refreshProfile();
      setFeedback({
        type: 'success',
        message:
          'Biometric profile registered securely. You can now complete face-recognition attendance verification.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Enrollment failed.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBiometrics = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await apiFetch('/api/student/face-enrollment', { method: 'DELETE' });
      setEnrollment(null);
      setConfirmDeleteOpen(false);
      setIsReenrolling(false);
      resetOnboardingWizard(false);
      await refreshProfile();
      setFeedback({
        type: 'success',
        message:
          'Your facial biometric descriptor has been permanently erased. Complete onboarding anytime to re-enable face verification.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Deletion failed.',
      });
    } finally {
      setSaving(false);
    }
  };

  const showOnboardingWizard = !enrollment || isReenrolling;

  return (
    <AppShell
      title="My Profile & Facial Biometrics"
      subtitle="Manage your OUTR academic identity and secure biometric onboarding for face-recognition attendance"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Academic Profile Card */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5 self-start">
          <div className="flex items-center gap-4 pb-5 border-b border-slate-100">
            <OutrLogo size="lg" />
            <div>
              <div className="text-xs text-slate-500">OUTR Student Identity</div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                {user?.fullName}
              </h2>
              <div className="text-xs text-slate-600">{user?.email}</div>
            </div>
          </div>

          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-4 py-1 border-b border-slate-100">
              <dt className="text-slate-500 shrink-0">Registration No.</dt>
              <dd className="font-mono font-semibold text-slate-900 text-right">
                {user?.studentProfile?.registrationNo || '—'}
              </dd>
            </div>
            {user?.studentProfile?.schoolName && (
              <div className="flex justify-between gap-4 py-1 border-b border-slate-100">
                <dt className="text-slate-500 shrink-0">School / Dept.</dt>
                <dd className="font-medium text-slate-900 text-right">
                  {user.studentProfile.schoolName}
                </dd>
              </div>
            )}
            {user?.studentProfile?.degreeName && (
              <div className="flex justify-between gap-4 py-1 border-b border-slate-100">
                <dt className="text-slate-500 shrink-0">Degree</dt>
                <dd className="font-medium text-slate-900 text-right">
                  {user.studentProfile.degreeName}
                </dd>
              </div>
            )}
            {user?.studentProfile?.courseName && (
              <div className="flex justify-between gap-4 py-1 border-b border-slate-100">
                <dt className="text-slate-500 shrink-0">Branch / Course</dt>
                <dd className="font-medium text-slate-900 text-right">
                  {user.studentProfile.courseName}
                </dd>
              </div>
            )}
            {user?.studentProfile?.semesterName && (
              <div className="flex justify-between gap-4 py-1 border-b border-slate-100">
                <dt className="text-slate-500 shrink-0">Semester</dt>
                <dd className="font-medium text-slate-900 text-right">
                  {user.studentProfile.semesterName}
                </dd>
              </div>
            )}
            <div className="flex justify-between gap-4 py-1 border-b border-slate-100">
              <dt className="text-slate-500 shrink-0">Admission Batch</dt>
              <dd className="font-mono text-slate-900 tabular-nums">
                {user?.studentProfile?.batchYear || '—'}
              </dd>
            </div>
            <div className="flex justify-between py-1">
              <dt className="text-slate-500">Biometric Status</dt>
              <dd>
                {loading ? (
                  <span className="text-xs text-slate-400">Checking...</span>
                ) : enrollment ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Enrolled</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                    <AlertCircle className="w-4 h-4" />
                    <span>Onboarding Required</span>
                  </span>
                )}
              </dd>
            </div>
          </dl>

          {!loading && !enrollment && (
            <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
              <span className="font-semibold block mb-1">
                Attendance Verification Prerequisite
              </span>
              Complete the 4-step biometric onboarding on the right to unlock QR + Face Recognition classroom attendance check-ins.
            </div>
          )}

          {enrollment && (
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                <span>Stored Biometric Metadata</span>
              </div>
              <div className="text-xs text-slate-600 font-mono break-all">
                SHA-256: {enrollment.templateHash.slice(0, 32)}...
              </div>
              <div className="text-xs text-slate-500">
                Consented: {new Date(enrollment.consentTimestamp).toLocaleString('en-IN')} · Retention: {enrollment.retentionDays} days
              </div>

              {!confirmDeleteOpen ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Biometric Data</span>
                </button>
              ) : (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 space-y-2">
                  <p className="text-xs text-rose-900 font-medium">
                    Permanently erase your facial descriptor? You will need to complete onboarding again before marking attendance.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleDeleteBiometrics}
                      className="px-3 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-semibold hover:bg-rose-800 disabled:opacity-50"
                    >
                      {saving ? 'Erasing...' : 'Confirm Erase'}
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setConfirmDeleteOpen(false)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Biometric Onboarding & Liveness Verification Panel */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                {activeToolTab === 'liveness'
                  ? 'Liveness Presence Verification Check'
                  : enrollment && !isReenrolling
                  ? 'Biometric Profile Active'
                  : isReenrolling
                  ? 'Update Facial Biometric Profile'
                  : 'Biometric Profile Onboarding'}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                {activeToolTab === 'liveness'
                  ? 'Verify live human presence using natural eye-blink analysis.'
                  : 'Privacy-preserving onboarding: SmartAttend computes a 64-D mathematical facial vector on-device. Raw photos are never uploaded or stored.'}
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setActiveToolTab('enroll')}
                className={`px-3 py-1.5 rounded-md transition-colors ${
                  activeToolTab === 'enroll'
                    ? 'bg-white text-[#0B2545] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {enrollment ? 'Biometric Profile' : 'Onboarding'}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setLivenessTestResult(null);
                  setActiveToolTab('liveness');
                }}
                className={`px-3 py-1.5 rounded-md transition-colors ${
                  activeToolTab === 'liveness'
                    ? 'bg-white text-[#0B2545] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Test Liveness
              </button>
            </div>
          </div>

          {activeToolTab === 'liveness' ? (
            <div className="space-y-4">
              {livenessTestResult && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-1">
                  <div className="font-bold text-sm flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    <span>Liveness Check Passed — User Presence Confirmed</span>
                  </div>
                  <div className="font-mono text-emerald-800">
                    Actions: {livenessTestResult.completedSteps.join(', ')} · Completed in{' '}
                    {(livenessTestResult.durationMs / 1000).toFixed(1)}s
                  </div>
                </div>
              )}
              <LivenessDetection
                confirmLabel="Verify Presence"
                onSuccess={(res) => setLivenessTestResult(res)}
              />
            </div>
          ) : (
            <>
              {feedback && (
                <div
                  role="alert"
                  className={`p-3.5 rounded-lg text-sm border ${
                    feedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {feedback.message}
                </div>
              )}

              {loading ? (
                <div className="h-56 bg-slate-50 border border-slate-200 rounded-xl animate-pulse" />
              ) : !showOnboardingWizard && enrollment ? (
                /* Enrolled Ready State */
                <div className="space-y-5">
                  <div className="p-5 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-start gap-3.5">
                    <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
                    <div className="space-y-1.5">
                      <h4 className="font-display text-sm font-bold text-emerald-950">
                        Ready for Face-Recognition Attendance Verification
                      </h4>
                      <p className="text-xs text-emerald-900 leading-relaxed">
                        Your 64-dimensional biometric descriptor is enrolled and verified. During classroom check-in, your live camera feed is matched against this reference alongside rotating QR, liveness, and geofence checks.
                      </p>
                      <div className="text-[11px] font-mono text-emerald-800 pt-1">
                        Enrolled on {new Date(enrollment.enrolledAt).toLocaleString('en-IN')} · Fingerprint {enrollment.templateHash.slice(0, 16)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="font-semibold text-slate-800">Zero Raw Photos</div>
                      <div className="text-slate-500 mt-0.5">
                        Only normalized numeric features are stored.
                      </div>
                    </div>
                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="font-semibold text-slate-800">SHA-256 Protected</div>
                      <div className="text-slate-500 mt-0.5">
                        Integrity-hashed and audit logged per update.
                      </div>
                    </div>
                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="font-semibold text-slate-800">365-Day Retention</div>
                      <div className="text-slate-500 mt-0.5">
                        Subject to student right-to-erasure anytime.
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={startReenrollment}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Re-enroll / Update Biometrics</span>
                    </button>

                    <Link
                      to="/student/verify"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0B2545] text-white text-xs sm:text-sm font-semibold hover:bg-[#13315C] transition-colors"
                    >
                      <QrCode className="w-4 h-4" />
                      <span>Proceed to Mark Attendance</span>
                    </Link>
                  </div>
                </div>
              ) : (
                /* 4-Step Secure Biometric Onboarding Wizard */
                <div className="space-y-5">
                  {/* Stepper Indicator */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {ONBOARDING_STEPS.map((item) => {
                      const isDone = onboardingStep > item.step;
                      const isCurrent = onboardingStep === item.step;
                      return (
                        <div
                          key={item.step}
                          className={`p-2.5 rounded-lg border text-xs transition-colors ${
                            isDone
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                              : isCurrent
                              ? 'bg-slate-50 border-[#0B2545] text-[#0B2545]'
                              : 'bg-white border-slate-200 text-slate-400'
                          }`}
                        >
                          <div className="font-mono text-[10px] font-bold">
                            {isDone ? 'VERIFIED' : `STEP 0${item.step}`}
                          </div>
                          <div className="font-semibold mt-0.5 truncate">
                            {item.title}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* STEP 1: Privacy & Explicit Consent */}
                  {onboardingStep === 1 && (
                    <div className="space-y-4">
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs text-slate-700">
                        <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                          <Lock className="w-4 h-4 text-[#0B2545]" />
                          <span>Biometric Privacy & Security Architecture</span>
                        </div>
                        <ul className="space-y-1.5 list-disc pl-5 text-slate-600">
                          <li>
                            <strong>On-Device Extraction:</strong> Your browser computes a 64-dimensional mathematical facial vector. Raw camera images are never uploaded or saved.
                          </li>
                          <li>
                            <strong>Anti-Spoof Onboarding:</strong> Before capturing your template, you will pass a quick live eye-blink presence check so static photos cannot be enrolled.
                          </li>
                          <li>
                            <strong>Retention & Erasure:</strong> Templates are SHA-256 hashed, retained for 365 days strictly for OUTR attendance verification, and erasable at any time.
                          </li>
                        </ul>
                      </div>

                      <label className="flex items-start gap-3 p-3.5 rounded-lg bg-white border border-slate-300 cursor-pointer hover:border-[#0B2545] transition-colors">
                        <input
                          type="checkbox"
                          checked={consentChecked}
                          onChange={(e) => {
                            setConsentChecked(e.target.checked);
                            if (e.target.checked) setFeedback(null);
                          }}
                          className="mt-1 rounded border-slate-300 text-[#0B2545]"
                        />
                        <span className="text-xs text-slate-700 leading-relaxed">
                          I give explicit consent to Odisha University of Technology and Research (OUTR) to compute and store my numerical facial biometric descriptor strictly for multi-factor classroom attendance verification, subject to a 365-day retention policy and my right to delete it at any time.
                        </span>
                      </label>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        {isReenrolling ? (
                          <button
                            type="button"
                            onClick={cancelReenrollment}
                            className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Cancel Update
                          </button>
                        ) : (
                          <span className="text-xs text-slate-500">
                            Step 1 of 4 · Explicit Consent Required
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={handleConsentContinue}
                          disabled={!consentChecked}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0B2545] text-white text-xs sm:text-sm font-semibold hover:bg-[#13315C] disabled:opacity-50 transition-colors"
                        >
                          <span>Agree & Begin Liveness Check</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* STEP 2: Liveness Anti-Spoof Check */}
                  {onboardingStep === 2 && (
                    <div className="space-y-4">
                      <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                        <span className="font-semibold text-slate-900">
                          Anti-Spoof Presence Verification:
                        </span>{' '}
                        Complete the eye-blink liveness prompt below to confirm a live student is registering this biometric template.
                      </div>

                      <LivenessDetection
                        confirmLabel="Presence Verified · Continue to Face Capture"
                        onSuccess={handleLivenessVerified}
                      />

                      <div className="flex justify-start">
                        <button
                          type="button"
                          onClick={() => setOnboardingStep(1)}
                          className="text-xs font-semibold text-slate-600 hover:text-slate-900 hover:underline"
                        >
                          ← Back to Privacy Notice
                        </button>
                      </div>
                    </div>
                  )}

                  {/* STEP 3: Multi-Sample Facial Capture */}
                  {onboardingStep === 3 && (
                    <div className="space-y-4">
                      <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-semibold text-slate-900">
                            {SAMPLE_PROMPTS[Math.min(capturedSamples.length, 2)]}
                          </span>
                        </div>
                        <span className="font-mono font-semibold text-[#0B2545]">
                          Samples: {capturedSamples.length}/3
                        </span>
                      </div>

                      {cameraError && (
                        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800">
                          {cameraError}
                        </div>
                      )}

                      <div className="relative bg-slate-950 rounded-xl overflow-hidden aspect-[4/3] max-h-[420px] w-full flex items-center justify-center">
                        {cameraActive ? (
                          <>
                            <video
                              ref={videoRef}
                              playsInline
                              muted
                              className="w-full h-full object-cover scale-x-[-1]"
                            />
                            <div className="absolute inset-0 pointer-events-none flex items-center justify-center p-4">
                              <div
                                className={`h-[82%] aspect-[4/5] max-w-[80%] rounded-full border-2 transition-colors ${
                                  faceDetected
                                    ? 'border-emerald-400'
                                    : 'border-amber-300/80'
                                }`}
                              />
                            </div>
                            <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
                              <div className="px-3 py-1.5 rounded-lg bg-slate-900/85 text-xs text-white font-medium">
                                {faceDetected
                                  ? 'Face Aligned · Ready to Capture'
                                  : 'Center your face inside the oval guide'}
                              </div>
                              <div className="px-2.5 py-1.5 rounded-lg bg-slate-900/85 text-[11px] font-mono text-slate-200">
                                ROI: {skinCoveragePct}%
                              </div>
                            </div>
                          </>
                        ) : (
                          <div className="text-center p-6 text-slate-300">
                            <Camera className="w-10 h-10 mx-auto text-slate-500 mb-2" />
                            <div className="text-sm font-medium">
                              Face Capture Camera Ready
                            </div>
                            <div className="text-xs text-slate-400 mt-1">
                              Open your camera and capture 3 consistent facial reference samples.
                            </div>
                          </div>
                        )}
                        <canvas ref={canvasRef} className="hidden" />
                      </div>

                      {/* Per-Sample Progress Slots */}
                      <div className="grid grid-cols-3 gap-2.5 text-xs">
                        {[0, 1, 2].map((idx) => {
                          const done = capturedSamples.length > idx;
                          return (
                            <div
                              key={idx}
                              className={`p-2.5 rounded-lg border flex items-center justify-between ${
                                done
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                  : 'bg-slate-50 border-slate-200 text-slate-500'
                              }`}
                            >
                              <span className="font-semibold">Sample {idx + 1}</span>
                              {done ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                              ) : (
                                <span className="font-mono text-[11px]">Pending</span>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          {!cameraActive ? (
                            <button
                              type="button"
                              onClick={startCamera}
                              className="px-4 py-2 rounded-lg bg-[#0B2545] text-white text-xs font-semibold hover:bg-[#13315C] inline-flex items-center gap-2"
                            >
                              <Camera className="w-4 h-4" />
                              <span>Open Capture Camera</span>
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={captureSample}
                                className="px-4 py-2 rounded-lg bg-[#0B2545] text-white text-xs font-semibold hover:bg-[#13315C]"
                              >
                                Capture Sample ({capturedSamples.length}/3)
                              </button>
                              <button
                                type="button"
                                onClick={stopCamera}
                                className="px-3.5 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                              >
                                Stop Camera
                              </button>
                            </>
                          )}

                          {capturedSamples.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setCapturedSamples([]);
                                setFeedback(null);
                              }}
                              className="px-3 py-2 rounded-lg border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-50"
                            >
                              Retake Samples
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            stopCamera();
                            setOnboardingStep(2);
                          }}
                          className="text-xs font-semibold text-slate-600 hover:text-slate-900 hover:underline"
                        >
                          ← Back to Liveness
                        </button>
                      </div>
                    </div>
                  )}

                  {/* STEP 4: Review & Save Biometric Profile */}
                  {onboardingStep === 4 && (
                    <div className="space-y-4">
                      <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-3">
                        <div className="flex items-center gap-2 text-sm font-bold text-emerald-950">
                          <ShieldCheck className="w-5 h-5 text-emerald-700" />
                          <span>Biometric Onboarding Ready to Commit</span>
                        </div>
                        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                          <div className="p-3 rounded-lg bg-white border border-emerald-100">
                            <dt className="text-slate-500">Privacy Consent</dt>
                            <dd className="font-semibold text-emerald-800 mt-0.5">
                              Explicitly Accepted
                            </dd>
                          </div>
                          <div className="p-3 rounded-lg bg-white border border-emerald-100">
                            <dt className="text-slate-500">Liveness Verification</dt>
                            <dd className="font-semibold text-emerald-800 mt-0.5">
                              Passed ({onboardingLiveness?.completedSteps.join(', ')})
                            </dd>
                          </div>
                          <div className="p-3 rounded-lg bg-white border border-emerald-100">
                            <dt className="text-slate-500">Template Quality</dt>
                            <dd className="font-semibold text-emerald-800 mt-0.5">
                              3/3 Samples · {sampleConsistencyPct ?? 95}% Consistency
                            </dd>
                          </div>
                        </dl>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => {
                            setCapturedSamples([]);
                            setSampleConsistencyPct(null);
                            setOnboardingStep(3);
                          }}
                          className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          Retake Facial Samples
                        </button>

                        <button
                          type="button"
                          disabled={saving}
                          onClick={handleEnrollSubmit}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-700 text-white text-xs sm:text-sm font-semibold hover:bg-emerald-800 disabled:opacity-50 transition-colors"
                        >
                          <UserCheck className="w-4 h-4" />
                          <span>
                            {saving
                              ? 'Encrypting & Saving Descriptor...'
                              : 'Save Biometric Profile'}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
};
