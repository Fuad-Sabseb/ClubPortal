import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Megaphone, Plus, X } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { ApiError, apiRequest } from '../../lib/apiClient';
import type {
  AnnouncementAudience,
  AnnouncementsListResponse,
} from '../../types/communication';

interface ClubAnnouncementsPanelProps {
  clubId: string;
  canPost: boolean;
}

const AUDIENCE_BADGE: Record<AnnouncementAudience, string> = {
  public: 'bg-green-50 text-green-700 border-green-200',
  members_only: 'bg-blue-50 text-blue-700 border-blue-200',
  leaders_only: 'bg-purple-50 text-purple-700 border-purple-200',
};

export function ClubAnnouncementsPanel({ clubId, canPost }: ClubAnnouncementsPanelProps) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<AnnouncementAudience>('members_only');
  const [saving, setSaving] = useState(false);

  const { data, isLoading } = useQuery<AnnouncementsListResponse>({
    queryKey: ['announcements', clubId],
    queryFn: () =>
      apiRequest<AnnouncementsListResponse>(`/api/announcements?clubId=${clubId}&limit=20`),
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || body.trim().length < 5) {
      showToast('Enter a title and announcement body (min 5 characters)', 'error');
      return;
    }

    setSaving(true);
    try {
      await apiRequest('/api/announcements', {
        method: 'POST',
        body: { clubId, title: title.trim(), body: body.trim(), audience },
      });
      showToast('Announcement posted', 'success');
      setTitle('');
      setBody('');
      setModalOpen(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['announcements'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      ]);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to post announcement', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Megaphone className="h-5 w-5 text-blue-600" />
          <h2 className="text-base font-semibold text-gray-900">Club Announcements</h2>
        </div>
        {canPost && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Post Announcement
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="h-24 bg-gray-100 rounded-lg animate-pulse" />
      ) : data?.data.length === 0 ? (
        <p className="text-sm text-gray-500">No announcements posted yet.</p>
      ) : (
        <div className="space-y-3">
          {data?.data.map((ann) => (
            <div key={ann.id} className="border border-gray-100 rounded-lg p-4 bg-gray-50">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold text-sm text-gray-900">{ann.title}</h3>
                <span
                  className={`px-2 py-0.5 text-[11px] font-medium rounded-full border capitalize ${
                    AUDIENCE_BADGE[ann.audience]
                  }`}
                >
                  {ann.audience.replace('_', ' ')}
                </span>
              </div>
              <p className="mt-1.5 text-sm text-gray-700 whitespace-pre-line">{ann.body}</p>
              <div className="mt-2 text-[11px] text-gray-400">
                Posted by {ann.authorName ?? 'Club Leader'} ·{' '}
                {new Date(ann.createdAt).toLocaleString()}
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-white rounded-xl border border-gray-200 shadow-xl max-w-md w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">New Announcement</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-gray-400 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Audience</label>
                <select
                  value={audience}
                  onChange={(e) => setAudience(e.target.value as AnnouncementAudience)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
                >
                  <option value="public">Public (Anyone)</option>
                  <option value="members_only">Members Only</option>
                  <option value="leaders_only">Leaders Only</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Message</label>
                <textarea
                  rows={4}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving ? 'Posting...' : 'Post'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
