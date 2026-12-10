import { useEffect, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { UserCheck, X } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { ApiError, apiRequest } from '../../lib/apiClient';
import type { User } from '../../types/auth';
import type { ClubAdvisorSummary } from '../../types/clubs';

interface AdvisorAssignmentModalProps {
  open: boolean;
  clubId: string;
  clubName: string;
  currentAdvisors: ClubAdvisorSummary[];
  onClose: () => void;
  onUpdated: (advisors: ClubAdvisorSummary[]) => void;
}

export function AdvisorAssignmentModal({
  open,
  clubId,
  clubName,
  currentAdvisors,
  onClose,
  onUpdated,
}: AdvisorAssignmentModalProps) {
  const { showToast } = useToast();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const { data: advisorsData, isLoading } = useQuery<{ data: User[] }>({
    queryKey: ['users', 'faculty_advisor'],
    queryFn: () =>
      apiRequest<{ data: User[] }>('/api/users?role=faculty_advisor&limit=100'),
    enabled: open,
  });

  useEffect(() => {
    if (open) {
      setSelectedIds(currentAdvisors.map((a) => a.id));
      setError(null);
    }
  }, [open, currentAdvisors]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const toggle = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) {
      setError('Every club must have at least one assigned Faculty Advisor (BR-2).');
      return;
    }

    setError(null);
    setSaving(true);
    try {
      const res = await apiRequest<{ advisors: ClubAdvisorSummary[] }>(
        `/api/clubs/${clubId}/advisors`,
        {
          method: 'PUT',
          body: { advisorUserIds: selectedIds },
        }
      );
      showToast('Faculty Advisors updated', 'success');
      onUpdated(res.advisors);
      onClose();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to update advisors', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bg-white rounded-xl border border-gray-200 shadow-xl max-w-md w-full p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-gray-200">
          <div className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-blue-600" />
            <h2 className="text-lg font-semibold text-gray-900">Manage Faculty Advisors</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-3 text-sm text-gray-600">
          Assign at least one Faculty Advisor to <strong>{clubName}</strong>.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="max-h-56 overflow-y-auto border border-gray-200 rounded-lg p-3 space-y-2 bg-gray-50">
            {isLoading && <p className="text-xs text-gray-500">Loading advisors...</p>}
            {advisorsData?.data.map((adv) => (
              <label
                key={adv.id}
                className="flex items-start gap-2.5 text-sm text-gray-800 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={selectedIds.includes(adv.id)}
                  onChange={() => toggle(adv.id)}
                  className="mt-0.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <div>
                  <div className="font-medium">{adv.fullName}</div>
                  <div className="text-xs text-gray-500">
                    {adv.email} {adv.department ? `· ${adv.department}` : ''}
                  </div>
                </div>
              </label>
            ))}
          </div>

          {error && <p className="text-red-600 text-xs">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Advisors'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
