import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  Edit3,
  MapPin,
  Send,
  Users,
  X,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { EventFormModal } from '../components/events/EventFormModal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError, apiRequest } from '../lib/apiClient';
import type { EventDetailResponse, EventRegistrationItem } from '../types/events';

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, memberships } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [editOpen, setEditOpen] = useState(false);
  const [reviewNotes, setReviewNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const { data, isLoading, isError } = useQuery<EventDetailResponse>({
    queryKey: ['event', id],
    queryFn: () => apiRequest<EventDetailResponse>(`/api/events/${id}`),
    enabled: Boolean(id),
  });

  const event = data?.event;
  const isAdmin = user?.role === 'student_union_admin';
  const isClubLeader = Boolean(
    event &&
      memberships.some(
        (m) => m.clubId === event.clubId && m.status === 'active' && m.clubRole !== 'member'
      )
  );
  const canManage = isAdmin || isClubLeader;

  const { data: attendanceData } = useQuery<{ registrations: EventRegistrationItem[] }>({
    queryKey: ['event-attendance', id],
    queryFn: () =>
      apiRequest<{ registrations: EventRegistrationItem[] }>(`/api/events/${id}/attendance`),
    enabled: Boolean(id && user && (canManage || user.role === 'faculty_advisor')),
  });

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto p-6 space-y-4">
        <div className="h-48 bg-gray-200 rounded-xl animate-pulse" />
        <div className="h-48 bg-gray-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (isError || !data || !event) {
    return (
      <div className="max-w-3xl mx-auto p-6">
        <div className="bg-white rounded-xl border border-red-200 p-8 text-center">
          <p className="text-sm text-red-600 font-medium">Event not found or access denied.</p>
          <Link
            to="/events"
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Events
          </Link>
        </div>
      </div>
    );
  }

  const canReview =
    (event.status === 'pending_advisor' && (user?.role === 'faculty_advisor' || isAdmin)) ||
    (event.status === 'pending_union' && isAdmin);

  const handleRsvp = async (rsvpStatus: 'registered' | 'cancelled') => {
    setBusy(true);
    try {
      await apiRequest(`/api/events/${event.id}/rsvp`, {
        method: 'POST',
        body: { rsvpStatus },
      });
      showToast(
        rsvpStatus === 'registered' ? 'RSVP confirmed!' : 'RSVP cancelled',
        rsvpStatus === 'registered' ? 'success' : 'info'
      );
      await queryClient.invalidateQueries({ queryKey: ['event', id] });
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'RSVP failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitForApproval = async () => {
    setBusy(true);
    try {
      await apiRequest(`/api/events/${event.id}/submit`, { method: 'POST' });
      showToast('Event submitted for Faculty Advisor review', 'success');
      await queryClient.invalidateQueries({ queryKey: ['event', id] });
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Submit failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleReview = async (decision: 'approve' | 'reject') => {
    setBusy(true);
    try {
      await apiRequest(`/api/events/${event.id}/review`, {
        method: 'PATCH',
        body: { decision, reviewNotes: reviewNotes.trim() || undefined },
      });
      showToast(`Event ${decision}d`, decision === 'approve' ? 'success' : 'info');
      setReviewNotes('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['event', id] }),
        queryClient.invalidateQueries({ queryKey: ['events'] }),
      ]);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Review failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAttendance = async (userId: string, attended: boolean) => {
    try {
      await apiRequest(`/api/events/${event.id}/attendance/${userId}`, {
        method: 'PATCH',
        body: { attended },
      });
      await queryClient.invalidateQueries({ queryKey: ['event-attendance', id] });
      showToast(attended ? 'Checked in attendee' : 'Check-in removed', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Attendance update failed', 'error');
    }
  };

  const isRegistered = data.myRsvp?.rsvpStatus === 'registered';

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      <Link
        to="/events"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Event Calendar
      </Link>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        {event.bannerUrl && (
          <img
            src={event.bannerUrl}
            alt={event.title}
            className="w-full h-56 object-cover border-b border-gray-200"
          />
        )}

        <div className="p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                {event.clubSlug && (
                  <Link
                    to={`/clubs/${event.clubSlug}`}
                    className="text-xs font-semibold text-blue-600 hover:underline"
                  >
                    {event.clubName}
                  </Link>
                )}
                <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-gray-100 text-gray-700 capitalize">
                  {event.status.replace('_', ' ')}
                </span>
                {event.isMajor && (
                  <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-purple-100 text-purple-800">
                    Major Event
                  </span>
                )}
              </div>
              <h1 className="mt-2 text-2xl font-bold text-gray-900">{event.title}</h1>
            </div>

            <div className="flex flex-wrap gap-2">
              {user && event.status === 'approved' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleRsvp(isRegistered ? 'cancelled' : 'registered')}
                  className={`px-4 py-2 text-sm font-medium rounded-lg ${
                    isRegistered
                      ? 'border border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
                      : 'bg-blue-600 text-white hover:bg-blue-700'
                  }`}
                >
                  {isRegistered ? 'Cancel RSVP' : 'RSVP to Event'}
                </button>
              )}

              {canManage && (event.status === 'draft' || event.status === 'rejected') && (
                <>
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                  >
                    <Edit3 className="h-4 w-4" />
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSubmitForApproval}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                  >
                    <Send className="h-4 w-4" />
                    Submit for Approval
                  </button>
                </>
              )}
            </div>
          </div>

          {event.status === 'rejected' && event.reviewNotes && (
            <div className="rounded-lg bg-red-50 border border-red-200 p-3.5 text-sm text-red-700 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">Revision Requested:</span> {event.reviewNotes}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm text-gray-600 bg-gray-50 rounded-lg p-4 border border-gray-100">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-gray-400 shrink-0" />
              <div>
                <div className="text-xs text-gray-400">When</div>
                <div className="font-medium text-gray-800">
                  {new Date(event.startTime).toLocaleString()}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-gray-400 shrink-0" />
              <div>
                <div className="text-xs text-gray-400">Where</div>
                <div className="font-medium text-gray-800">{event.location}</div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-gray-400 shrink-0" />
              <div>
                <div className="text-xs text-gray-400">RSVPs</div>
                <div className="font-medium text-gray-800">
                  {data.rsvpCount}
                  {event.capacity ? ` / ${event.capacity}` : ' registered'}
                </div>
              </div>
            </div>
          </div>

          <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-line">
            {event.description}
          </p>
        </div>
      </div>

      {/* Advisor / Student Union Approval Controls */}
      {canReview && (
        <div className="bg-white rounded-xl border border-amber-200 shadow-sm p-6 space-y-4">
          <h2 className="text-base font-semibold text-gray-900">
            {event.status === 'pending_advisor'
              ? 'Faculty Advisor Review'
              : 'Student Union Major Event Review'}
          </h2>
          <textarea
            rows={2}
            value={reviewNotes}
            onChange={(e) => setReviewNotes(e.target.value)}
            placeholder="Optional review notes or revision feedback..."
            className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleReview('approve')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-60"
            >
              <Check className="h-4 w-4" />
              Approve Event
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleReview('reject')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-60"
            >
              <X className="h-4 w-4" />
              Reject / Request Revision
            </button>
          </div>
        </div>
      )}

      {/* Attendance Check-In Table */}
      {attendanceData && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 space-y-4">
          <h2 className="text-base font-semibold text-gray-900">
            RSVP &amp; Attendance Roster ({attendanceData.registrations.length})
          </h2>
          {attendanceData.registrations.length === 0 ? (
            <p className="text-sm text-gray-500">No students have RSVP&apos;d yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-gray-500 uppercase bg-gray-50 border-y border-gray-200">
                  <tr>
                    <th className="px-3 py-2">Student</th>
                    <th className="px-3 py-2">Student ID</th>
                    <th className="px-3 py-2">RSVP</th>
                    <th className="px-3 py-2 text-right">Attended</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {attendanceData.registrations.map((reg) => (
                    <tr key={reg.id}>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-gray-900">{reg.user.fullName}</div>
                        <div className="text-xs text-gray-500">{reg.user.email}</div>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-gray-600">
                        {reg.user.studentId ?? 'N/A'}
                      </td>
                      <td className="px-3 py-2.5 text-xs capitalize">{reg.rsvpStatus}</td>
                      <td className="px-3 py-2.5 text-right">
                        {canManage && reg.rsvpStatus === 'registered' ? (
                          <input
                            type="checkbox"
                            checked={reg.attended}
                            onChange={(e) => handleToggleAttendance(reg.userId, e.target.checked)}
                            className="h-4 w-4 rounded border-gray-300 text-green-600"
                            aria-label={`Mark ${reg.user.fullName} attended`}
                          />
                        ) : (
                          <span className="text-xs">{reg.attended ? 'Yes' : 'No'}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <EventFormModal
        open={editOpen}
        initialEvent={event}
        onClose={() => setEditOpen(false)}
        onSaved={() => {
          void queryClient.invalidateQueries({ queryKey: ['event', id] });
          void queryClient.invalidateQueries({ queryKey: ['events'] });
        }}
      />
    </div>
  );
}
