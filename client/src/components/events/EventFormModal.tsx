import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Upload, X } from 'lucide-react';
import { z } from 'zod';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ApiError, apiRequest } from '../../lib/apiClient';
import type { UploadResponse } from '../../types/clubs';
import type { EventItem } from '../../types/events';

interface EventFormModalProps {
  open: boolean;
  fixedClubId?: string;
  initialEvent?: EventItem | null;
  onClose: () => void;
  onSaved: (event: EventItem) => void;
}

const eventSchema = z
  .object({
    clubId: z.string().uuid('Select a club'),
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(160),
    description: z.string().trim().min(10, 'Description must be at least 10 characters'),
    location: z.string().trim().min(2, 'Location is required').max(160),
    startTime: z.string().min(1, 'Start time is required'),
    endTime: z.string().min(1, 'End time is required'),
    capacity: z.string().optional(),
  })
  .refine(
    (d) => {
      if (!d.startTime || !d.endTime) return true;
      return new Date(d.endTime) > new Date(d.startTime);
    },
    { path: ['endTime'], message: 'End time must be after start time' }
  );

function toLocalDatetimeInput(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function EventFormModal({
  open,
  fixedClubId,
  initialEvent,
  onClose,
  onSaved,
}: EventFormModalProps) {
  const { memberships } = useAuth();
  const { showToast } = useToast();
  const isEdit = Boolean(initialEvent);

  const ledClubs = memberships.filter(
    (m) => m.status === 'active' && m.clubRole !== 'member'
  );

  const [clubId, setClubId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [isMajor, setIsMajor] = useState(false);
  const [capacity, setCapacity] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initialEvent) {
      setClubId(initialEvent.clubId);
      setTitle(initialEvent.title);
      setDescription(initialEvent.description);
      setLocation(initialEvent.location);
      setStartTime(toLocalDatetimeInput(initialEvent.startTime));
      setEndTime(toLocalDatetimeInput(initialEvent.endTime));
      setIsMajor(initialEvent.isMajor);
      setCapacity(initialEvent.capacity !== null ? String(initialEvent.capacity) : '');
      setBannerUrl(initialEvent.bannerUrl ?? '');
    } else {
      setClubId(fixedClubId ?? ledClubs[0]?.clubId ?? '');
      setTitle('');
      setDescription('');
      setLocation('');
      setStartTime('');
      setEndTime('');
      setIsMajor(false);
      setCapacity('');
      setBannerUrl('');
    }
    setFieldErrors({});
  }, [open, initialEvent, fixedClubId]);

  const handleBannerUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('folder', 'banners');
    formData.append('file', file);

    setUploading(true);
    try {
      const res = await apiRequest<UploadResponse>('/api/uploads', {
        method: 'POST',
        body: formData,
      });
      setBannerUrl(res.url);
      showToast('Event banner uploaded', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Banner upload failed', 'error');
    } finally {
      setUploading(false);
    }
  };

  const submitForm = async (submitForApproval: boolean) => {
    const parsed = eventSchema.safeParse({
      clubId,
      title,
      description,
      location,
      startTime,
      endTime,
      capacity,
    });

    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0]);
        if (!errs[key]) errs[key] = issue.message;
      }
      setFieldErrors(errs);
      return;
    }

    const capNum = parsed.data.capacity?.trim()
      ? Number.parseInt(parsed.data.capacity.trim(), 10)
      : null;
    if (capNum !== null && (Number.isNaN(capNum) || capNum <= 0)) {
      setFieldErrors({ capacity: 'Capacity must be a positive number' });
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      const payload = {
        title: parsed.data.title,
        description: parsed.data.description,
        location: parsed.data.location,
        startTime: new Date(parsed.data.startTime).toISOString(),
        endTime: new Date(parsed.data.endTime).toISOString(),
        isMajor,
        capacity: capNum,
        bannerUrl: bannerUrl || undefined,
      };

      if (isEdit && initialEvent) {
        const res = await apiRequest<{ event: EventItem }>(`/api/events/${initialEvent.id}`, {
          method: 'PATCH',
          body: payload,
        });
        showToast('Event updated', 'success');
        onSaved(res.event);
      } else {
        const res = await apiRequest<{ event: EventItem }>(
          `/api/clubs/${parsed.data.clubId}/events`,
          {
            method: 'POST',
            body: { ...payload, submit: submitForApproval },
          }
        );
        showToast(
          submitForApproval ? 'Event submitted for Faculty Advisor approval' : 'Event saved as draft',
          'success'
        );
        onSaved(res.event);
      }
      onClose();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to save event', 'error');
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void submitForm(!isEdit);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitForm(!isEdit);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bg-white rounded-xl border border-gray-200 shadow-xl max-w-xl w-full p-6 my-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">
            {isEdit ? 'Edit Event' : 'Create Club Event'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
          {!isEdit && !fixedClubId && (
            <div>
              <label htmlFor="ev-club" className="block text-sm font-medium text-gray-700 mb-1">
                Club
              </label>
              <select
                id="ev-club"
                value={clubId}
                onChange={(e) => setClubId(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg bg-white"
              >
                <option value="">Select club...</option>
                {ledClubs.map((m) => (
                  <option key={m.clubId} value={m.clubId}>
                    {m.clubName} ({m.clubRole.replace('_', ' ')})
                  </option>
                ))}
              </select>
              {fieldErrors.clubId && (
                <p className="text-red-600 text-xs mt-1">{fieldErrors.clubId}</p>
              )}
            </div>
          )}

          <div>
            <label htmlFor="ev-title" className="block text-sm font-medium text-gray-700 mb-1">
              Event Title
            </label>
            <input
              id="ev-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Annual JiT Hackathon 2026"
              className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500"
            />
            {fieldErrors.title && <p className="text-red-600 text-xs mt-1">{fieldErrors.title}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ev-start" className="block text-sm font-medium text-gray-700 mb-1">
                Start Date &amp; Time
              </label>
              <input
                id="ev-start"
                type="datetime-local"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500"
              />
              {fieldErrors.startTime && (
                <p className="text-red-600 text-xs mt-1">{fieldErrors.startTime}</p>
              )}
            </div>

            <div>
              <label htmlFor="ev-end" className="block text-sm font-medium text-gray-700 mb-1">
                End Date &amp; Time
              </label>
              <input
                id="ev-end"
                type="datetime-local"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500"
              />
              {fieldErrors.endTime && (
                <p className="text-red-600 text-xs mt-1">{fieldErrors.endTime}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ev-loc" className="block text-sm font-medium text-gray-700 mb-1">
                Location
              </label>
              <input
                id="ev-loc"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Main Auditorium"
                className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500"
              />
              {fieldErrors.location && (
                <p className="text-red-600 text-xs mt-1">{fieldErrors.location}</p>
              )}
            </div>

            <div>
              <label htmlFor="ev-cap" className="block text-sm font-medium text-gray-700 mb-1">
                Capacity (Optional)
              </label>
              <input
                id="ev-cap"
                type="number"
                min={1}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                placeholder="Unlimited"
                className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500"
              />
              {fieldErrors.capacity && (
                <p className="text-red-600 text-xs mt-1">{fieldErrors.capacity}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="ev-desc" className="block text-sm font-medium text-gray-700 mb-1">
              Description
            </label>
            <textarea
              id="ev-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500"
            />
            {fieldErrors.description && (
              <p className="text-red-600 text-xs mt-1">{fieldErrors.description}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isMajor}
                onChange={(e) => setIsMajor(e.target.checked)}
                className="rounded border-gray-300 text-blue-600"
              />
              <span>
                Major Campus Event{' '}
                <span className="text-xs text-gray-500">(requires Student Union approval)</span>
              </span>
            </label>

            <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              {uploading ? 'Uploading...' : bannerUrl ? 'Change Banner' : 'Upload Banner'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleBannerUpload}
                className="hidden"
                disabled={uploading}
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            {!isEdit && (
              <button
                type="button"
                disabled={saving || uploading}
                onClick={() => void submitForm(false)}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 disabled:opacity-60"
              >
                Save Draft
              </button>
            )}
            <button
              type="submit"
              disabled={saving || uploading}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Submit for Approval'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
