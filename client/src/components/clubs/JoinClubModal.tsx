import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, UserPlus, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ApiError, apiRequest } from '../../lib/apiClient';

interface JoinClubModalProps {
  open: boolean;
  clubId: string;
  clubName: string;
  onClose: () => void;
  onJoined: () => void;
}

export function JoinClubModal({
  open,
  clubId,
  clubName,
  onClose,
  onJoined,
}: JoinClubModalProps) {
  const { activeClubCount, refreshMe } = useAuth();
  const { showToast } = useToast();
  const [motivation, setMotivation] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const atLimit = activeClubCount >= 5;

  const submitForm = async () => {
    if (atLimit) return;
    setSubmitting(true);
    try {
      await apiRequest(`/api/clubs/${clubId}/memberships`, {
        method: 'POST',
        body: { motivation: motivation.trim() || undefined },
      });
      await refreshMe();
      showToast(`Membership request sent to ${clubName}`, 'success');
      setMotivation('');
      onJoined();
      onClose();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to submit request', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void submitForm();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitForm();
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
            <UserPlus className="h-5 w-5 text-blue-600" />
            <h2 className="text-lg font-semibold text-gray-900">Join {clubName}</h2>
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

        <div className="mt-4 flex items-center justify-between text-xs bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
          <span className="text-gray-600">Your Active Clubs (BR-3 Limit)</span>
          <span className={`font-semibold ${atLimit ? 'text-red-600' : 'text-blue-700'}`}>
            {activeClubCount} / 5
          </span>
        </div>

        {atLimit && (
          <div className="mt-3 rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Limit Reached: You are already an active member of 5 clubs. Leave an existing club
              before joining another.
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor="join-motivation" className="block text-sm font-medium text-gray-700 mb-1">
              Why would you like to join? (Optional)
            </label>
            <textarea
              id="join-motivation"
              rows={3}
              value={motivation}
              onChange={(e) => setMotivation(e.target.value)}
              disabled={atLimit}
              placeholder="Share your interests or skills..."
              className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500 disabled:bg-gray-100"
            />
          </div>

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
              disabled={atLimit || submitting}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
