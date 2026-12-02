import React, { useEffect, useState } from 'react';
import { Crosshair, MapPin, Plus, Save, Trash2 } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { apiFetch } from '../../lib/api';

interface Classroom {
  id: number;
  code: string;
  name: string;
  building: string;
  floor: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  capacity: number;
}

export const AdminClassroomsPage: React.FC = () => {
  const [rooms, setRooms] = useState<Classroom[]>([]);
  const [editing, setEditing] = useState<Classroom | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    code: '',
    name: '',
    building: 'Academic Block B',
    floor: '2nd Floor',
    latitude: '20.27585',
    longitude: '85.77642',
    radiusMeters: '60',
    capacity: '70',
  });
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = async () => {
    const res = await apiFetch<{ classrooms: Classroom[] }>('/api/admin/classrooms');
    setRooms(res.classrooms);
  };

  useEffect(() => {
    load();
  }, []);

  const captureCurrentGps = (target: 'add' | 'edit') => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        if (target === 'add') {
          setForm((p) => ({ ...p, latitude: lat, longitude: lng }));
        } else if (editing) {
          setEditing({
            ...editing,
            latitude: Number(lat),
            longitude: Number(lng),
          });
        }
        setFeedback(`Captured current GPS coordinates (${lat}, ${lng})`);
      },
      () => {
        setFeedback('Unable to read GPS location from browser.');
      },
      { enableHighAccuracy: true }
    );
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/classrooms', {
      method: 'POST',
      body: JSON.stringify(form),
    });
    setShowAdd(false);
    await load();
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    await apiFetch(`/api/admin/classrooms/${editing.id}`, {
      method: 'PATCH',
      body: JSON.stringify(editing),
    });
    setEditing(null);
    setFeedback('Classroom geofence coordinates updated.');
    await load();
  };

  const handleDelete = async (id: number) => {
    try {
      await apiFetch(`/api/admin/classrooms/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Cannot delete active classroom.'
      );
    }
  };

  return (
    <AppShell
      title="Classrooms & Geofencing Coordinates"
      subtitle="Configure WGS84 campus coordinates and permitted Haversine radius per lecture hall"
      primaryAction={
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B2545] text-white text-xs sm:text-sm font-semibold hover:bg-[#13315C] whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Add Classroom</span>
        </button>
      }
    >
      {feedback && (
        <div className="mb-4 p-3 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-800">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {rooms.map((room) => (
          <div
            key={room.id}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-mono font-bold text-[#0B2545]">
                  {room.code} · {room.building}
                </div>
                <h2 className="font-display text-base font-bold text-slate-900 mt-0.5">
                  {room.name}
                </h2>
                <div className="text-xs text-slate-500 mt-0.5">
                  {room.floor} · Capacity {room.capacity} seats
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setEditing(room)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Edit Geofence
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(room.id)}
                  className="p-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 grid grid-cols-3 gap-3 text-xs font-mono tabular-nums">
              <div>
                <div className="text-slate-400">Latitude</div>
                <div className="text-slate-800 font-semibold">{room.latitude}</div>
              </div>
              <div>
                <div className="text-slate-400">Longitude</div>
                <div className="text-slate-800 font-semibold">{room.longitude}</div>
              </div>
              <div>
                <div className="text-slate-400">Radius</div>
                <div className="text-emerald-700 font-bold">
                  {room.radiusMeters} m
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Edit Geofence Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Configure {editing.code} Geofence
              </h3>
              <button
                type="button"
                onClick={() => captureCurrentGps('edit')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B2545] hover:underline"
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>Use My GPS</span>
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Room Name
                </label>
                <input
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Latitude
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={editing.latitude}
                    onChange={(e) =>
                      setEditing({ ...editing, latitude: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Longitude
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={editing.longitude}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        longitude: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Permitted Radius (Meters)
                </label>
                <input
                  type="number"
                  min={10}
                  max={500}
                  required
                  value={editing.radiusMeters}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      radiusMeters: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B2545] text-white text-xs font-semibold"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Geofence</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Classroom Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Add Classroom Geofence
              </h3>
              <button
                type="button"
                onClick={() => captureCurrentGps('add')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B2545] hover:underline"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Use My GPS</span>
              </button>
            </div>
            <form onSubmit={handleAdd} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Code (e.g. AB-402)"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                />
                <input
                  type="number"
                  required
                  placeholder="Radius (m)"
                  value={form.radiusMeters}
                  onChange={(e) =>
                    setForm({ ...form, radiusMeters: e.target.value })
                  }
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <input
                required
                placeholder="Classroom Name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  type="number"
                  step="any"
                  placeholder="Latitude"
                  value={form.latitude}
                  onChange={(e) =>
                    setForm({ ...form, latitude: e.target.value })
                  }
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                />
                <input
                  required
                  type="number"
                  step="any"
                  placeholder="Longitude"
                  value={form.longitude}
                  onChange={(e) =>
                    setForm({ ...form, longitude: e.target.value })
                  }
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#0B2545] text-white text-xs font-semibold"
                >
                  Save Classroom
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
};
