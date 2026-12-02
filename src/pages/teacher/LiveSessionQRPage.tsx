import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Edit3,
  RefreshCw,
  ShieldAlert,
  Square,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { OutrLogo } from '../../components/OutrLogo';
import { StatusIndicator } from '../../components/StatusBadge';
import { apiFetch } from '../../lib/api';

interface LiveMonitorData {
  session: {
    id: number;
    sessionCode: string;
    status: string;
    subjectCode: string;
    subjectName: string;
    sectionName: string;
    classroomCode: string;
    classroomName: string;
    radiusMeters: number;
    startedAt: string;
    expiresAt: string;
  };
  roster: Array<{
    studentId: number;
    registrationNo: string;
    rollNumber: string;
    fullName: string;
    status: string;
    verificationMethod: string | null;
    faceScore: number | null;
    distanceMeters: number | null;
    overrideReason: string | null;
    markedAt: string | null;
  }>;
  logs: Array<{
    id: number;
    stage: string;
    outcome: string;
    reasonCode: string;
    details: string | null;
    createdAt: string;
    studentName: string | null;
    registrationNo: string | null;
  }>;
}

export const LiveSessionQRPage: React.FC = () => {
  const { id } = useParams();
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrPayloadText, setQrPayloadText] = useState<string>('');
  const [qrExpiresAt, setQrExpiresAt] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const [monitor, setMonitor] = useState<LiveMonitorData | null>(null);
  const [activeTab, setActiveTab] = useState<'roster' | 'security'>('roster');
  const [stopping, setStopping] = useState(false);

  // Manual override modal state
  const [overrideTarget, setOverrideTarget] = useState<{
    studentId: number;
    fullName: string;
    registrationNo: string;
  } | null>(null);
  const [overrideStatus, setOverrideStatus] = useState<
    'MANUAL_PRESENT' | 'EXCUSED' | 'ABSENT'
  >('MANUAL_PRESENT');
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideSaving, setOverrideSaving] = useState(false);
  const [overrideError, setOverrideError] = useState<string | null>(null);

  const loadQrAndLive = useCallback(async () => {
    if (!id) return;
    try {
      const [qrRes, liveRes] = await Promise.all([
        apiFetch<{
          qrToken: {
            token: string;
            expiresAt: string;
            qrPayload: string;
          } | null;
        }>(`/api/teacher/sessions/${id}/qr`),
        apiFetch<LiveMonitorData>(`/api/teacher/sessions/${id}/live`),
      ]);

      setMonitor(liveRes);
      if (qrRes.qrToken) {
        setQrPayloadText(qrRes.qrToken.qrPayload);
        setQrExpiresAt(qrRes.qrToken.expiresAt);
        const url = await QRCode.toDataURL(qrRes.qrToken.qrPayload, {
          width: 340,
          margin: 2,
          color: { dark: '#0B2545', light: '#FFFFFF' },
        });
        setQrDataUrl(url);
      } else {
        setQrDataUrl('');
      }
    } catch (err) {
      console.error('Live poll error:', err);
    }
  }, [id]);

  useEffect(() => {
    loadQrAndLive();
    const timer = setInterval(loadQrAndLive, 5000);
    return () => clearInterval(timer);
  }, [loadQrAndLive]);

  const handleCopyToken = async () => {
    if (!qrPayloadText) return;
    await navigator.clipboard.writeText(qrPayloadText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleStopSession = async () => {
    if (!id) return;
    setStopping(true);
    try {
      await apiFetch(`/api/teacher/sessions/${id}/stop`, { method: 'POST' });
      await loadQrAndLive();
    } finally {
      setStopping(false);
    }
  };

  const handleManualOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overrideTarget || !id) return;
    setOverrideSaving(true);
    setOverrideError(null);
    try {
      await apiFetch(`/api/teacher/sessions/${id}/manual-review`, {
        method: 'POST',
        body: JSON.stringify({
          studentId: overrideTarget.studentId,
          status: overrideStatus,
          reason: overrideReason,
        }),
      });
      setOverrideTarget(null);
      setOverrideReason('');
      await loadQrAndLive();
    } catch (err) {
      setOverrideError(
        err instanceof Error ? err.message : 'Manual review update failed.'
      );
    } finally {
      setOverrideSaving(false);
    }
  };

  const sess = monitor?.session;
  const presentCount =
    monitor?.roster.filter(
      (r) => r.status === 'PRESENT' || r.status === 'MANUAL_PRESENT'
    ).length || 0;
  const totalCount = monitor?.roster.length || 0;
  const rejectedCount =
    monitor?.logs.filter((l) => l.outcome === 'REJECTED').length || 0;

  return (
    <AppShell
      title={
        sess
          ? `${sess.subjectCode} · Live Attendance Session`
          : 'Live Attendance Session'
      }
      subtitle={
        sess
          ? `${sess.subjectName} · Section ${sess.sectionName} · ${sess.classroomCode} (${sess.radiusMeters}m geofence)`
          : 'Loading session telemetry...'
      }
      primaryAction={
        sess?.status === 'ACTIVE' ? (
          <button
            type="button"
            disabled={stopping}
            onClick={handleStopSession}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-700 text-white text-xs sm:text-sm font-semibold hover:bg-rose-800 whitespace-nowrap"
          >
            <Square className="w-3.5 h-3.5" />
            <span>{stopping ? 'Closing...' : 'Stop Session'}</span>
          </button>
        ) : null
      }
    >
      {monitor && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Dynamic Classroom QR Projector Card */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col items-center text-center">
            <div className="w-full flex items-center justify-between text-xs pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <OutrLogo size="sm" />
                <span className="font-mono font-semibold text-slate-700">
                  {sess?.sessionCode}
                </span>
              </div>
              <StatusIndicator status={sess?.status || 'ACTIVE'} />
            </div>

            {sess?.status === 'ACTIVE' && qrDataUrl ? (
              <div className="py-5 space-y-4 w-full flex flex-col items-center">
                <div className="p-3 bg-white border border-slate-200 rounded-xl">
                  <img
                    src={qrDataUrl}
                    alt="Dynamic Session QR Code"
                    className="w-64 h-64 object-contain"
                  />
                </div>
                <div className="text-xs text-slate-600 space-y-1">
                  <div className="font-semibold text-slate-900">
                    Dynamic QR Rotates Automatically
                  </div>
                  <div className="font-mono text-[11px] text-slate-500">
                    Current token expires:{' '}
                    {qrExpiresAt
                      ? new Date(qrExpiresAt).toLocaleTimeString('en-IN')
                      : '—'}
                  </div>
                </div>

                <div className="w-full flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={handleCopyToken}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copied ? 'Token Copied' : 'Copy QR Payload'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={loadQrAndLive}
                    className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    title="Refresh telemetry"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-16 text-sm text-slate-500">
                This attendance session is closed. Dynamic QR generation has stopped and unverified tokens are revoked.
              </div>
            )}

            <div className="w-full pt-4 border-t border-slate-100 grid grid-cols-3 gap-2 text-center">
              <div>
                <div className="text-xs text-slate-500">Verified</div>
                <div className="font-display text-lg font-bold text-emerald-700 tabular-nums">
                  {presentCount}/{totalCount}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Pending</div>
                <div className="font-display text-lg font-bold text-slate-800 tabular-nums">
                  {totalCount - presentCount}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Rejected</div>
                <div className="font-display text-lg font-bold text-rose-700 tabular-nums">
                  {rejectedCount}
                </div>
              </div>
            </div>
          </div>

          {/* Right: Live Roster & Security Feed */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-4">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setActiveTab('roster')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                    activeTab === 'roster'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Live Roster ({totalCount})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('security')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors inline-flex items-center gap-1.5 ${
                    activeTab === 'security'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Verification Log ({monitor.logs.length})</span>
                </button>
              </div>
              <span className="text-[11px] text-slate-500">Auto-refreshes every 5s</span>
            </div>

            {activeTab === 'roster' ? (
              <div className="overflow-x-auto flex-1">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Student</th>
                      <th className="py-3 px-4 font-semibold text-right">Face</th>
                      <th className="py-3 px-4 font-semibold text-right">Geo</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold text-right">Review</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {monitor.roster.map((st) => (
                      <tr key={st.studentId} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{st.fullName}</div>
                          <div className="text-xs font-mono text-slate-500">
                            {st.registrationNo}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right text-xs font-mono tabular-nums">
                          {st.faceScore != null
                            ? `${(st.faceScore * 100).toFixed(0)}%`
                            : '—'}
                        </td>
                        <td className="py-3 px-4 text-right text-xs font-mono tabular-nums">
                          {st.distanceMeters != null ? `${st.distanceMeters}m` : '—'}
                        </td>
                        <td className="py-3 px-4">
                          <StatusIndicator status={st.status} />
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setOverrideTarget({
                                studentId: st.studentId,
                                fullName: st.fullName,
                                registrationNo: st.registrationNo,
                              });
                              setOverrideError(null);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Override</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 overflow-y-auto max-h-[480px]">
                {monitor.logs.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    No verification events logged for this session yet.
                  </div>
                ) : (
                  monitor.logs.map((log) => (
                    <div key={log.id} className="p-4 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-semibold text-slate-900">
                          {log.studentName || 'Student'} · {log.stage} ({log.reasonCode})
                        </div>
                        <StatusIndicator status={log.outcome} />
                      </div>
                      <div className="text-xs text-slate-600">{log.details}</div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {new Date(log.createdAt).toLocaleTimeString('en-IN')}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Manual Review Modal */}
      {overrideTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900">
                Manual Exceptional Review
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {overrideTarget.fullName} ({overrideTarget.registrationNo}) · Logged permanently in OUTR Audit Trail
              </p>
            </div>

            {overrideError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                {overrideError}
              </div>
            )}

            <form onSubmit={handleManualOverride} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Attendance Decision
                </label>
                <select
                  value={overrideStatus}
                  onChange={(e) =>
                    setOverrideStatus(
                      e.target.value as 'MANUAL_PRESENT' | 'EXCUSED' | 'ABSENT'
                    )
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="MANUAL_PRESENT">Mark Manual Present</option>
                  <option value="EXCUSED">Mark Excused (Duty / Medical)</option>
                  <option value="ABSENT">Mark Absent</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Mandatory Audit Reason
                </label>
                <textarea
                  required
                  minLength={5}
                  rows={3}
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="e.g. Device camera hardware failure verified physically in AB-304"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOverrideTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={overrideSaving}
                  className="px-4 py-2 rounded-lg bg-[#0B2545] text-white text-xs font-semibold hover:bg-[#13315C]"
                >
                  {overrideSaving ? 'Recording...' : 'Save Audit Override'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
};
