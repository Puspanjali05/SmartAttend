import React, { useEffect, useState } from 'react';
import { Save, Upload } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { OutrLogo } from '../../components/OutrLogo';
import { useAuth } from '../../contexts/AuthContext';
import { apiFetch } from '../../lib/api';

interface AuditRow {
  id: number;
  actorEmail: string | null;
  actorRole: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: string | null;
  ipAddress: string | null;
  createdAt: string;
}

export const AdminAuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditRow[]>([]);

  useEffect(() => {
    apiFetch<{ logs: AuditRow[] }>('/api/admin/audit-logs').then((res) =>
      setLogs(res.logs)
    );
  }, []);

  return (
    <AppShell
      title="System Security & Audit Logs"
      subtitle="Immutable trail of administrative actions, manual overrides, and authentication events"
    >
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 font-semibold">Timestamp</th>
                <th className="py-3 px-4 font-semibold">Actor</th>
                <th className="py-3 px-4 font-semibold">Action</th>
                <th className="py-3 px-4 font-semibold">Entity</th>
                <th className="py-3 px-4 font-semibold">Metadata</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    {new Date(l.createdAt).toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <div className="font-semibold text-slate-900">
                      {l.actorEmail || 'System'}
                    </div>
                    <div className="text-slate-500">
                      {l.actorRole || 'SYSTEM'} · {l.ipAddress || 'local'}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs font-mono font-semibold text-[#0B2545]">
                    {l.action}
                  </td>
                  <td className="py-3 px-4 text-xs font-mono text-slate-700">
                    {l.entityType} {l.entityId ? `#${l.entityId}` : ''}
                  </td>
                  <td className="py-3 px-4 text-xs font-mono text-slate-500 max-w-xs truncate">
                    {l.metadata || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
};

export const AdminSettingsPage: React.FC = () => {
  const { refreshMetadata } = useAuth();
  const [settings, setSettings] = useState<Record<string, string>>({
    face_match_threshold: '0.82',
    default_geofence_radius: '60',
    qr_rotation_seconds: '20',
    biometric_retention_days: '365',
    custom_logo_data_url: '',
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ settings: Record<string, string> }>('/api/admin/settings').then(
      (res) => setSettings((prev) => ({ ...prev, ...res.settings }))
    );
  }, []);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSettings((p) => ({ ...p, custom_logo_data_url: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      await apiFetch('/api/admin/settings', {
        method: 'POST',
        body: JSON.stringify(settings),
      });
      await refreshMetadata();
      setMessage('System thresholds and institutional branding saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="Platform & Institutional Settings"
      subtitle="Configure biometric matching thresholds, retention policies, and official OUTR branding"
    >
      <div className="max-w-2xl bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
        {message && (
          <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
            {message}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-5">
          {/* Official OUTR Logo Configuration */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <OutrLogo size="lg" />
              <div>
                <div className="text-sm font-bold text-slate-900">
                  Official OUTR University Logo
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Upload official PNG/JPG emblem to display across headers, favicon, and PDF reports.
                </div>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Logo</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={handleLogoUpload}
                className="hidden"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Facial Cosine Similarity Threshold (0.70 – 0.95)
              </label>
              <input
                type="number"
                step="0.01"
                min="0.65"
                max="0.98"
                value={settings.face_match_threshold}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    face_match_threshold: e.target.value,
                  })
                }
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Default Geofence Radius (Meters)
              </label>
              <input
                type="number"
                min="15"
                max="500"
                value={settings.default_geofence_radius}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    default_geofence_radius: e.target.value,
                  })
                }
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Default QR Rotation Interval (Seconds)
              </label>
              <input
                type="number"
                min="10"
                max="60"
                value={settings.qr_rotation_seconds}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    qr_rotation_seconds: e.target.value,
                  })
                }
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Biometric Descriptor Retention (Days)
              </label>
              <input
                type="number"
                min="30"
                max="1825"
                value={settings.biometric_retention_days}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    biometric_retention_days: e.target.value,
                  })
                }
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0B2545] text-white text-sm font-semibold hover:bg-[#13315C] disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Institutional Settings'}</span>
            </button>
          </div>
        </form>
      </div>
    </AppShell>
  );
};
