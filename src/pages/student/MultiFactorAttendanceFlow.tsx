import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  MapPin,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import {
  LivenessAction,
  LivenessDetection,
  LivenessVerificationResult,
} from '../../components/LivenessDetection';
import { apiFetch } from '../../lib/api';
import { analyzeVideoFrame } from '../../lib/faceVision';

type Stage = 'QR' | 'FACE' | 'LIVENESS' | 'GEO' | 'COMPLETE';

interface SessionMeta {
  id: number;
  sessionCode: string;
  subjectCode: string;
  subjectName: string;
  classroomCode: string;
  classroomName: string;
  radiusMeters: number;
}

export const MultiFactorAttendanceFlow: React.FC = () => {
  const [stage, setStage] = useState<Stage>('QR');
  const [claimNonce, setClaimNonce] = useState<string>('');
  const [sessionMeta, setSessionMeta] = useState<SessionMeta | null>(null);
  const [livenessChallenge, setLivenessChallenge] = useState<LivenessAction[]>([]);

  // Stage 1: QR
  const [qrScanning, setQrScanning] = useState(false);
  const [manualQrInput, setManualQrInput] = useState('');
  const [qrBusy, setQrBusy] = useState(false);

  // Stage 2: Face
  const [faceDetected, setFaceDetected] = useState(false);
  const [faceSimilarity, setFaceSimilarity] = useState<number | null>(null);
  const [faceBusy, setFaceBusy] = useState(false);

  // Stage 3: Liveness
  const [livenessBusy, setLivenessBusy] = useState(false);

  // Stage 4: Geofence
  const [geoBusy, setGeoBusy] = useState(false);
  const [geoResult, setGeoResult] = useState<{
    distanceMeters: number;
    allowedRadiusMeters: number;
    classroomCode: string;
  } | null>(null);

  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const prevGrayRef = useRef<Uint8Array | undefined>(undefined);
  const latestDescriptorRef = useRef<number[] | null>(null);

  const stopAllStreams = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setQrScanning(false);
  };

  useEffect(() => {
    return () => {
      stopAllStreams();
    };
  }, []);

  // QR Camera Scanner Loop
  useEffect(() => {
    if (!qrScanning || stage !== 'QR') return;
    let rafId = 0;
    let active = true;

    const scanLoop = () => {
      if (!active) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState >= 2) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(img.data, img.width, img.height);
          if (code && code.data) {
            stopAllStreams();
            validateQrToken(code.data);
            return;
          }
        }
      }
      rafId = requestAnimationFrame(scanLoop);
    };
    rafId = requestAnimationFrame(scanLoop);

    return () => {
      active = false;
      cancelAnimationFrame(rafId);
    };
  }, [qrScanning, stage]);

  // Face Biometric Vision Loop (Stage 2)
  useEffect(() => {
    if (stage !== 'FACE') return;
    let rafId = 0;
    let active = true;

    const initCam = async () => {
      try {
        if (!streamRef.current) {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
            audio: false,
          });
          streamRef.current = stream;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = streamRef.current;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        setError(
          'Unable to access front camera. Grant camera permission to continue biometric verification.'
        );
      }
    };
    initCam();

    const loop = () => {
      if (!active) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState >= 2) {
        const res = analyzeVideoFrame(video, canvas, prevGrayRef.current);
        prevGrayRef.current = res.grayBuffer;
        setFaceDetected(res.faceDetected);
        latestDescriptorRef.current = res.descriptor;
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      active = false;
      cancelAnimationFrame(rafId);
    };
  }, [stage]);

  const startQrScanner = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setQrScanning(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setError(
        'Camera access unavailable or denied. You can also paste the classroom QR token string below.'
      );
    }
  };

  const validateQrToken = async (rawQrInput: string) => {
    setError(null);
    setQrBusy(true);
    try {
      const res = await apiFetch<{
        claimNonce: string;
        livenessChallenge: LivenessAction[];
        session: SessionMeta;
      }>('/api/attendance/scan-qr', {
        method: 'POST',
        body: JSON.stringify({ rawQrInput }),
      });
      setClaimNonce(res.claimNonce);
      setLivenessChallenge(res.livenessChallenge);
      setSessionMeta(res.session);
      setStage('FACE');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'QR verification failed.');
    } finally {
      setQrBusy(false);
    }
  };

  const handleFaceVerify = async () => {
    if (!faceDetected || !latestDescriptorRef.current) {
      setError('Position your face clearly inside the alignment guide.');
      return;
    }
    setError(null);
    setFaceBusy(true);
    try {
      const res = await apiFetch<{
        verified: boolean;
        similarity: number;
      }>('/api/attendance/verify-face', {
        method: 'POST',
        body: JSON.stringify({
          claimNonce,
          descriptor: latestDescriptorRef.current,
        }),
      });
      setFaceSimilarity(res.similarity);
      setStage('LIVENESS');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Facial verification failed.');
    } finally {
      setFaceBusy(false);
    }
  };

  const handleLivenessSubmit = async (result: LivenessVerificationResult) => {
    setError(null);
    setLivenessBusy(true);
    try {
      await apiFetch('/api/attendance/verify-liveness', {
        method: 'POST',
        body: JSON.stringify({
          claimNonce,
          completedSteps: result.completedSteps,
          blinkDetected: result.blinkDetected,
        }),
      });
      stopAllStreams();
      setStage('GEO');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Liveness check failed.');
    } finally {
      setLivenessBusy(false);
    }
  };

  const handleGeofenceCommit = () => {
    setError(null);
    if (!navigator.geolocation) {
      setError('Browser Geolocation API is not supported on this device.');
      return;
    }
    setGeoBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await apiFetch<{
            distanceMeters: number;
            allowedRadiusMeters: number;
            classroomCode: string;
          }>('/api/attendance/verify-location-and-commit', {
            method: 'POST',
            body: JSON.stringify({
              claimNonce,
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              accuracyMeters: pos.coords.accuracy,
            }),
          });
          setGeoResult(res);
          setStage('COMPLETE');
        } catch (err) {
          setError(
            err instanceof Error
              ? err.message
              : 'Classroom geofence validation failed.'
          );
        } finally {
          setGeoBusy(false);
        }
      },
      (geoErr) => {
        setGeoBusy(false);
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setError(
            'Location permission denied. Enable GPS / Location permission in your browser to complete classroom geofencing.'
          );
        } else {
          setError(
            'Unable to acquire GPS coordinates. Move near a classroom window and retry.'
          );
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const steps: Array<{ key: Stage; num: string; label: string }> = [
    { key: 'QR', num: '01', label: 'Dynamic QR' },
    { key: 'FACE', num: '02', label: 'Facial Match' },
    { key: 'LIVENESS', num: '03', label: 'Liveness Check' },
    { key: 'GEO', num: '04', label: 'Classroom Geofence' },
  ];

  const currentIdx =
    stage === 'COMPLETE' ? 4 : steps.findIndex((s) => s.key === stage);

  return (
    <AppShell
      title="Multi-Factor Attendance Verification"
      subtitle="Sequential cryptographic QR, facial biometrics, liveness, and Haversine geofencing"
    >
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Stepper */}
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {steps.map((s, idx) => {
              const done = idx < currentIdx;
              const active = idx === currentIdx;
              return (
                <div
                  key={s.key}
                  className={`p-3 rounded-lg border ${
                    active
                      ? 'border-[#0B2545] bg-slate-50'
                      : done
                      ? 'border-emerald-200 bg-emerald-50/50'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-slate-500">{s.num}</span>
                    {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />}
                  </div>
                  <div className="text-xs font-bold text-slate-900 mt-1">
                    {s.label}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {sessionMeta && (
          <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <span className="font-bold text-slate-900">
                {sessionMeta.subjectCode} · {sessionMeta.subjectName}
              </span>
              <span className="text-slate-500 ml-2">
                {sessionMeta.classroomCode} ({sessionMeta.classroomName})
              </span>
            </div>
            <span className="font-mono text-slate-600">
              {sessionMeta.sessionCode}
            </span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800 flex items-start gap-3"
          >
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>{error}</div>
          </div>
        )}

        {/* STAGE 1: QR SCAN */}
        {stage === 'QR' && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                01. Scan Classroom Dynamic QR Code
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Point your camera at the rotating QR displayed on the lecture hall projector. Tokens expire automatically and are bound to a single claim.
              </p>
            </div>

            {qrScanning ? (
              <div className="relative bg-slate-950 rounded-xl overflow-hidden aspect-video">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="w-52 h-52 border-2 border-amber-400 rounded-xl" />
                </div>
                <button
                  type="button"
                  onClick={stopAllStreams}
                  className="absolute bottom-3 right-3 px-3 py-1.5 rounded-lg bg-slate-900/80 text-white text-xs font-semibold"
                >
                  Stop Scanner
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={startQrScanner}
                className="w-full py-10 border-2 border-dashed border-slate-300 rounded-xl hover:border-[#0B2545] hover:bg-slate-50 transition-colors flex flex-col items-center justify-center gap-2"
              >
                <QrCode className="w-10 h-10 text-[#0B2545]" />
                <span className="text-sm font-semibold text-slate-900">
                  Open Camera to Scan QR Code
                </span>
                <span className="text-xs text-slate-500">
                  Requires device camera permission
                </span>
              </button>
            )}
            <canvas ref={canvasRef} className="hidden" />

            <div className="pt-4 border-t border-slate-200">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Or Enter Dynamic QR Token / Payload Manually
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualQrInput}
                  onChange={(e) => setManualQrInput(e.target.value)}
                  placeholder="Paste QR token or JSON payload from teacher screen"
                  className="flex-1 px-3.5 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                />
                <button
                  type="button"
                  disabled={qrBusy || !manualQrInput.trim()}
                  onClick={() => validateQrToken(manualQrInput)}
                  className="px-4 py-2 rounded-lg bg-[#0B2545] text-white text-xs font-semibold hover:bg-[#13315C] disabled:opacity-50 whitespace-nowrap"
                >
                  {qrBusy ? 'Verifying...' : 'Verify Token'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STAGE 2: FACIAL RECOGNITION */}
        {stage === 'FACE' && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                02. Facial Biometric Verification
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Look straight into the front camera. Your live 64-dimensional descriptor will be compared against your enrolled biometric reference.
              </p>
            </div>

            <div className="relative bg-slate-950 rounded-xl overflow-hidden aspect-[4/3] max-h-[420px] w-full">
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover scale-x-[-1]"
              />
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center p-4">
                <div
                  className={`h-[82%] aspect-[4/5] max-w-[80%] rounded-full border-2 transition-colors ${
                    faceDetected ? 'border-emerald-400' : 'border-amber-300'
                  }`}
                />
              </div>
              <div className="absolute bottom-3 left-3 px-3 py-1.5 rounded-lg bg-slate-900/80 text-xs text-white">
                {faceDetected
                  ? 'Face Detected · Ready for Verification'
                  : 'Position face inside guide'}
              </div>
            </div>
            <canvas ref={canvasRef} className="hidden" />

            <div className="flex justify-end">
              <button
                type="button"
                disabled={faceBusy || !faceDetected}
                onClick={handleFaceVerify}
                className="px-5 py-2.5 rounded-lg bg-[#0B2545] text-white text-sm font-semibold hover:bg-[#13315C] disabled:opacity-50 inline-flex items-center gap-2"
              >
                <Camera className="w-4 h-4" />
                <span>{faceBusy ? 'Matching Biometrics...' : 'Verify Identity'}</span>
              </button>
            </div>
          </div>
        )}

        {/* STAGE 3: LIVENESS DETECTION */}
        {stage === 'LIVENESS' && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                03. Eye-Blink Liveness Verification
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Blink naturally once or twice to confirm live human presence before classroom geofencing.
              </p>
            </div>

            <LivenessDetection
              challenges={livenessChallenge}
              existingStream={streamRef.current}
              faceSimilarity={faceSimilarity}
              busy={livenessBusy}
              onSuccess={handleLivenessSubmit}
              onError={(msg) => setError(msg)}
            />
          </div>
        )}

        {/* STAGE 4: GEOFENCING */}
        {stage === 'GEO' && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                04. Classroom Geofence Verification
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Verify your physical presence inside {sessionMeta?.classroomCode} ({sessionMeta?.classroomName}) within {sessionMeta?.radiusMeters}m using the Haversine distance formula.
              </p>
            </div>

            <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-[#0B2545] shrink-0 mt-0.5" />
                <div className="text-xs text-slate-600 space-y-1">
                  <div className="font-semibold text-slate-900 text-sm">
                    Ready for GPS Coordinate Validation
                  </div>
                  <div>
                    Your browser will submit high-accuracy WGS84 coordinates to the OUTR backend validation engine.
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={geoBusy}
                onClick={handleGeofenceCommit}
                className="px-5 py-2.5 rounded-lg bg-[#0B2545] text-white text-sm font-semibold hover:bg-[#13315C] disabled:opacity-50 whitespace-nowrap"
              >
                {geoBusy ? 'Checking GPS & Committing...' : 'Verify Location & Mark Present'}
              </button>
            </div>
          </div>
        )}

        {/* STAGE 5: COMPLETE */}
        {stage === 'COMPLETE' && geoResult && (
          <div className="bg-white border border-emerald-200 rounded-xl p-8 text-center space-y-4">
            <ShieldCheck className="w-12 h-12 text-emerald-700 mx-auto" />
            <h2 className="font-display text-xl font-bold text-slate-900">
              Attendance Marked & Cryptographically Verified
            </h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              All four verification factors passed for {sessionMeta?.subjectCode} ({sessionMeta?.subjectName}).
            </p>
            <div className="inline-flex flex-wrap justify-center gap-6 px-6 py-3 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono tabular-nums text-slate-700">
              <span>Face Match: {faceSimilarity ? `${(faceSimilarity * 100).toFixed(1)}%` : 'Verified'}</span>
              <span>Liveness: Passed</span>
              <span>
                Geofence: {geoResult.distanceMeters}m / {geoResult.allowedRadiusMeters}m
              </span>
            </div>
            <div className="pt-2">
              <Link
                to="/student"
                className="inline-flex items-center px-5 py-2.5 rounded-lg bg-[#0B2545] text-white text-sm font-semibold hover:bg-[#13315C]"
              >
                Return to Student Dashboard
              </Link>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
};
