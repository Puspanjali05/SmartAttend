import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Eye,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { analyzeVideoFrame } from '../lib/faceVision';

export type LivenessAction = 'BLINK';

export interface LivenessVerificationResult {
  completedSteps: LivenessAction[];
  blinkDetected: boolean;
  durationMs: number;
}

interface LivenessDetectionProps {
  /** Server-assigned or caller-provided challenge actions. Defaults to ['BLINK']. */
  challenges?: LivenessAction[];
  /** Optional active camera stream to reuse (e.g., from an earlier facial-match step). */
  existingStream?: MediaStream | null;
  /** Optional match confidence badge from prior facial verification step. */
  faceSimilarity?: number | null;
  /** External submission state (e.g., while posting to verification API). */
  busy?: boolean;
  /** Label for the primary confirmation button. */
  confirmLabel?: string;
  /** @deprecated No longer needed since eye blink is the sole challenge; kept optional for prop compatibility. */
  allowRandomize?: boolean;
  /** Automatically invoke onSuccess once the blink check passes. */
  autoSubmit?: boolean;
  onSuccess: (result: LivenessVerificationResult) => void;
  onError?: (message: string) => void;
}

const BLINK_CONFIG = {
  prompt: 'Blink your eyes naturally once or twice',
  hint: 'Close both eyelids briefly and reopen while looking at the camera.',
};

export function generateRandomLivenessActions(): LivenessAction[] {
  return ['BLINK'];
}

export const LivenessDetection: React.FC<LivenessDetectionProps> = ({
  challenges,
  existingStream = null,
  faceSimilarity = null,
  busy = false,
  confirmLabel = 'Confirm Liveness & Proceed',
  autoSubmit = false,
  onSuccess,
  onError,
}) => {
  const activeChallenges = useMemo<LivenessAction[]>(
    () => (challenges && challenges.length > 0 ? ['BLINK'] : ['BLINK']),
    [challenges]
  );

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [faceDetected, setFaceDetected] = useState(false);
  const [completedSteps, setCompletedSteps] = useState<LivenessAction[]>([]);
  const [blinkDetected, setBlinkDetected] = useState(false);
  const [telemetry, setTelemetry] = useState({
    eyeContrast: 0,
    skinCoverage: 0,
  });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ownedStreamRef = useRef<MediaStream | null>(null);

  // Lightweight computer-vision tracking refs
  const prevGrayRef = useRef<Uint8Array | undefined>(undefined);
  const eyeBaselineRef = useRef<number[]>([]);
  const eyeDippedRef = useRef(false);
  const startedAtRef = useRef<number>(Date.now());
  const autoSubmittedRef = useRef(false);
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  onSuccessRef.current = onSuccess;
  onErrorRef.current = onError;

  const resetTracking = useCallback(() => {
    eyeBaselineRef.current = [];
    eyeDippedRef.current = false;
    startedAtRef.current = Date.now();
    autoSubmittedRef.current = false;
    setCompletedSteps([]);
    setBlinkDetected(false);
    setTelemetry({ eyeContrast: 0, skinCoverage: 0 });
  }, []);

  useEffect(() => {
    resetTracking();
  }, [activeChallenges, resetTracking]);

  // Initialize camera (reuse existingStream if provided, else acquire front webcam)
  useEffect(() => {
    let cancelled = false;

    const setupCamera = async () => {
      setCameraError(null);
      try {
        let activeStream = existingStream;
        if (!activeStream) {
          activeStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
            audio: false,
          });
          if (cancelled) {
            activeStream.getTracks().forEach((t) => t.stop());
            return;
          }
          ownedStreamRef.current = activeStream;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = activeStream;
          await videoRef.current.play().catch(() => {});
          if (!cancelled) setCameraReady(true);
        }
      } catch {
        const msg =
          'Front camera access is required for liveness verification. Please grant camera permission and retry.';
        if (!cancelled) {
          setCameraError(msg);
          onErrorRef.current?.(msg);
        }
      }
    };

    setupCamera();

    return () => {
      cancelled = true;
      if (ownedStreamRef.current) {
        ownedStreamRef.current.getTracks().forEach((t) => t.stop());
        ownedStreamRef.current = null;
      }
    };
  }, [existingStream]);

  // Real-time lightweight image analysis loop (eye blink & face ROI)
  useEffect(() => {
    if (!cameraReady) return;
    let rafId = 0;
    let active = true;

    const analyzeLoop = () => {
      if (!active) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (video && canvas && video.readyState >= 2) {
        const res = analyzeVideoFrame(video, canvas, prevGrayRef.current);
        prevGrayRef.current = res.grayBuffer;
        setFaceDetected(res.faceDetected);

        if (res.faceDetected) {
          // Eye-region vertical gradient blink check (baseline -> dip -> recovery)
          const rollingBase =
            eyeBaselineRef.current.length > 0
              ? eyeBaselineRef.current.reduce((a, b) => a + b, 0) /
                eyeBaselineRef.current.length
              : res.eyeContrastScore;

          if (rollingBase > 3.5 && res.eyeContrastScore < rollingBase * 0.84) {
            eyeDippedRef.current = true;
          } else {
            // Only update rolling open-eye baseline when eyes are not mid-blink
            eyeBaselineRef.current.push(res.eyeContrastScore);
            if (eyeBaselineRef.current.length > 20) {
              eyeBaselineRef.current.shift();
            }
            if (eyeDippedRef.current && res.eyeContrastScore >= rollingBase * 0.92) {
              eyeDippedRef.current = false;
              setBlinkDetected(true);
              setCompletedSteps((prev) =>
                prev.includes('BLINK') ? prev : [...prev, 'BLINK']
              );
            }
          }

          setTelemetry({
            eyeContrast: Number(res.eyeContrastScore.toFixed(2)),
            skinCoverage: Number((res.skinCoverage * 100).toFixed(1)),
          });
        }
      }

      rafId = requestAnimationFrame(analyzeLoop);
    };

    rafId = requestAnimationFrame(analyzeLoop);
    return () => {
      active = false;
      cancelAnimationFrame(rafId);
    };
  }, [cameraReady]);

  const allChallengesMet = completedSteps.includes('BLINK');

  const buildResult = useCallback(
    (): LivenessVerificationResult => ({
      completedSteps,
      blinkDetected,
      durationMs: Date.now() - startedAtRef.current,
    }),
    [blinkDetected, completedSteps]
  );

  // Optional auto-submit mode
  useEffect(() => {
    if (autoSubmit && allChallengesMet && !autoSubmittedRef.current && !busy) {
      autoSubmittedRef.current = true;
      onSuccessRef.current(buildResult());
    }
  }, [autoSubmit, allChallengesMet, busy, buildResult]);

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {!allChallengesMet ? (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0B2545] text-white text-xs font-semibold">
              <Eye className="w-4 h-4 shrink-0" />
              <span>Action Prompt: {BLINK_CONFIG.prompt}</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold">
              <ShieldCheck className="w-4 h-4" />
              <span>Live Human Presence Verified</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs font-mono">
          {faceSimilarity != null && (
            <span className="font-semibold text-emerald-700">
              Face Match: {(faceSimilarity * 100).toFixed(1)}%
            </span>
          )}
          <span
            className={`font-semibold ${
              faceDetected ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {faceDetected ? 'Face ROI Active' : 'Searching Face...'}
          </span>
        </div>
      </div>

      {cameraError && (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs sm:text-sm text-rose-800 flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{cameraError}</span>
        </div>
      )}

      {/* Camera & Blink Challenge Layout */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
        {/* Live Camera Feed */}
        <div className="md:col-span-7 relative bg-slate-950 rounded-xl overflow-hidden aspect-[4/3] flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-full h-full object-cover scale-x-[-1]"
          />

          {/* Face Alignment Overlay */}
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center p-4">
            <div
              className={`h-[82%] aspect-[4/5] max-w-[80%] rounded-full border-2 transition-colors ${
                allChallengesMet
                  ? 'border-emerald-400'
                  : faceDetected
                  ? 'border-sky-300'
                  : 'border-amber-300/80'
              }`}
            />
          </div>

          {!cameraReady && !cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 text-slate-300 text-xs gap-2">
              <Camera className="w-7 h-7 text-slate-400" />
              <span>Starting camera sensor...</span>
            </div>
          )}

          {/* Lightweight Image Analysis Telemetry Bar */}
          <div className="absolute bottom-2 left-2 right-2 px-3 py-1.5 rounded-lg bg-slate-900/85 text-[11px] font-mono text-slate-200 flex flex-wrap items-center justify-between gap-2">
            <span>Eye Grad: {telemetry.eyeContrast}</span>
            <span>ROI: {telemetry.skinCoverage}%</span>
          </div>
        </div>

        {/* Blink Presence Challenge */}
        <div className="md:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">
              Presence Challenge ({allChallengesMet ? 1 : 0}/1)
            </span>
          </div>

          <div
            className={`p-3 rounded-lg border text-xs transition-colors ${
              allChallengesMet
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-slate-50 border-[#0B2545] text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold">
                <Eye className="w-4 h-4 shrink-0" />
                <span>{BLINK_CONFIG.prompt}</span>
              </div>
              {allChallengesMet ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              ) : (
                <span className="text-[11px] font-mono text-[#0B2545] font-semibold">
                  Active
                </span>
              )}
            </div>
            {!allChallengesMet && (
              <div className="text-[11px] text-slate-500 mt-1.5 pl-6">
                {BLINK_CONFIG.hint}
              </div>
            )}
          </div>
        </div>
      </div>

      <canvas ref={canvasRef} className="hidden" />

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={resetTracking}
          className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Reset Blink Check</span>
        </button>

        <button
          type="button"
          disabled={busy || !allChallengesMet}
          onClick={() => onSuccess(buildResult())}
          className="px-5 py-2.5 rounded-lg bg-[#0B2545] text-white text-sm font-semibold hover:bg-[#13315C] disabled:opacity-50 inline-flex items-center gap-2"
        >
          <ShieldCheck className="w-4 h-4" />
          <span>{busy ? 'Validating Liveness...' : confirmLabel}</span>
        </button>
      </div>
    </div>
  );
};
