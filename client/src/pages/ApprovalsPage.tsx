import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Check, MapPin, ShieldCheck, Wallet, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError, apiRequest } from '../lib/apiClient';
import type { EventItem, EventsListResponse } from '../types/events';
import type { BudgetRequestItem } from '../types/finance';

export function ApprovalsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [approvedAmounts, setApprovedAmounts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const isAdmin = user?.role === 'student_union_admin';

  const { data: advisorEvents, isLoading: loadingAdvisorEvents } = useQuery<EventsListResponse>({
    queryKey: ['events', 'pending_advisor'],
    queryFn: () => apiRequest<EventsListResponse>('/api/events?status=pending_advisor&limit=50'),
  });

  const { data: unionEvents, isLoading: loadingUnionEvents } = useQuery<EventsListResponse>({
    queryKey: ['events', 'pending_union'],
    queryFn: () => apiRequest<EventsListResponse>('/api/events?status=pending_union&limit=50'),
    enabled: isAdmin,
  });

  const { data: advisorBudgets, isLoading: loadingAdvisorBudgets } = useQuery<{
    budgets: BudgetRequestItem[];
  }>({
    queryKey: ['budgets', 'pending_advisor'],
    queryFn: () => apiRequest<{ budgets: BudgetRequestItem[] }>('/api/budgets?status=pending_advisor'),
  });

  const { data: unionBudgets, isLoading: loadingUnionBudgets } = useQuery<{
    budgets: BudgetRequestItem[];
  }>({
    queryKey: ['budgets', 'pending_union'],
    queryFn: () => apiRequest<{ budgets: BudgetRequestItem[] }>('/api/budgets?status=pending_union'),
    enabled: isAdmin,
  });

  const pendingEvents: EventItem[] = [
    ...(isAdmin ? unionEvents?.data ?? [] : []),
    ...(advisorEvents?.data ?? []),
  ];

  const pendingBudgets: BudgetRequestItem[] = [
    ...(isAdmin ? unionBudgets?.budgets ?? [] : []),
    ...(advisorBudgets?.budgets ?? []),
  ];

  const handleEventReview = async (
    eventId: string,
    decision: 'approve' | 'reject',
    reviewNotes?: string
  ) => {
    setBusyId(eventId);
    try {
      await apiRequest(`/api/events/${eventId}/review`, {
        method: 'PATCH',
        body: { decision, reviewNotes: reviewNotes?.trim() || undefined },
      });
      showToast(`Event ${decision}d`, decision === 'approve' ? 'success' : 'info');
      setRejectingId(null);
      setNotes('');
      await queryClient.invalidateQueries({ queryKey: ['events'] });
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Review failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleBudgetReview = async (
    budget: BudgetRequestItem,
    decision: 'approve' | 'reject',
    reviewNotes?: string
  ) => {
    setBusyId(budget.id);
    const customAmt = approvedAmounts[budget.id]?.trim();
    const parsedAmt = customAmt ? Number.parseFloat(customAmt) : undefined;
    try {
      await apiRequest(`/api/budgets/${budget.id}/review`, {
        method: 'PATCH',
        body: {
          decision,
          approvedAmount: decision === 'approve' && parsedAmt && !Number.isNaN(parsedAmt) ? parsedAmt : undefined,
          reviewNotes: reviewNotes?.trim() || undefined,
        },
      });
      showToast(`Budget request ${decision}d`, decision === 'approve' ? 'success' : 'info');
      setRejectingId(null);
      setNotes('');
      await queryClient.invalidateQueries({ queryKey: ['budgets'] });
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Budget review failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const isLoading =
    loadingAdvisorEvents ||
    loadingAdvisorBudgets ||
    (isAdmin && (loadingUnionEvents || loadingUnionBudgets));

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-6">
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 flex items-center gap-3">
        <ShieldCheck className="h-6 w-6 text-blue-600" />
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Approvals Queue</h1>
          <p className="text-sm text-gray-600">
            {isAdmin
              ? 'Review major events and budgets (≥ 5,000 ETB) awaiting Student Union approval, plus advisor-level items.'
              : 'Review event proposals and budget requests submitted by your assigned clubs (BR-5).'}
          </p>
        </div>
      </div>

      {isLoading && (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-28 bg-gray-200 rounded-xl animate-pulse" />
          ))}
        </div>
      )}

      {!isLoading && pendingEvents.length === 0 && pendingBudgets.length === 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-sm text-gray-600">
          No pending events or budgets require your approval right now.
        </div>
      )}

      {/* Pending Events */}
      {!isLoading && pendingEvents.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-500">
            Pending Events ({pendingEvents.length})
          </h2>
          {pendingEvents.map((ev) => (
            <div
              key={ev.id}
              className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-blue-600">{ev.clubName}</span>
                  <span className="px-2 py-0.5 text-[11px] font-medium rounded-full bg-amber-50 text-amber-700 border border-amber-200 capitalize">
                    {ev.status.replace('_', ' ')}
                  </span>
                  {ev.isMajor && (
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-purple-100 text-purple-800">
                      Major Event
                    </span>
                  )}
                </div>

                <Link
                  to={`/events/${ev.id}`}
                  className="block text-lg font-semibold text-gray-900 hover:text-blue-600"
                >
                  {ev.title}
                </Link>

                <p className="text-xs text-gray-600 line-clamp-2">{ev.description}</p>

                <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500 pt-1">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {new Date(ev.startTime).toLocaleString()}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {ev.location}
                  </span>
                </div>
              </div>

              <div className="shrink-0">
                {rejectingId === ev.id ? (
                  <div className="flex flex-col gap-2 w-64">
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Revision feedback..."
                      className="px-3 py-1.5 text-xs border border-gray-300 rounded-lg"
                    />
                    <div className="flex gap-1.5 justify-end">
                      <button
                        type="button"
                        disabled={busyId === ev.id}
                        onClick={() => handleEventReview(ev.id, 'reject', notes)}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg bg-red-600 text-white hover:bg-red-700"
                      >
                        Confirm Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingId(null);
                          setNotes('');
                        }}
                        className="px-3 py-1.5 text-xs rounded-lg border border-gray-300 text-gray-600"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === ev.id}
                      onClick={() => handleEventReview(ev.id, 'approve')}
                      className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium rounded-lg bg-green-600 text-white hover:bg-green-700"
                    >
                      <Check className="h-4 w-4" />
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyId === ev.id}
                      onClick={() => setRejectingId(ev.id)}
                      className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium rounded-lg bg-red-600 text-white hover:bg-red-700"
                    >
                      <X className="h-4 w-4" />
                      Reject
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Pending Budgets */}
      {!isLoading && pendingBudgets.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-500">
            Pending Budget Requests ({pendingBudgets.length})
          </h2>
          {pendingBudgets.map((b) => (
            <div
              key={b.id}
              className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-blue-600">{b.clubName}</span>
                  <span className="px-2 py-0.5 text-[11px] font-medium rounded-full bg-amber-50 text-amber-700 border border-amber-200 capitalize">
                    {b.status.replace('_', ' ')}
                  </span>
                  {b.requestedAmount >= 5000 && (
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-purple-100 text-purple-800">
                      Major Budget (≥ 5,000 ETB)
                    </span>
                  )}
                </div>

                <div className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-gray-400" />
                  {b.title}
                </div>
                <p className="text-xs text-gray-600">{b.description}</p>
                <div className="text-xs text-gray-500">
                  Requested:{' '}
                  <strong className="text-gray-900">
                    {b.requestedAmount.toLocaleString()} ETB
                  </strong>{' '}
                  · Semester: {b.semester}
                </div>
              </div>

              <div className="shrink-0">
                {rejectingId === b.id ? (
                  <div className="flex flex-col gap-2 w-64">
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Rejection reason..."
                      className="px-3 py-1.5 text-xs border border-gray-300 rounded-lg"
                    />
                    <div className="flex gap-1.5 justify-end">
                      <button
                        type="button"
                        disabled={busyId === b.id}
                        onClick={() => handleBudgetReview(b, 'reject', notes)}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg bg-red-600 text-white hover:bg-red-700"
                      >
                        Confirm Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingId(null);
                          setNotes('');
                        }}
                        className="px-3 py-1.5 text-xs rounded-lg border border-gray-300 text-gray-600"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-end gap-2">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={approvedAmounts[b.id] ?? ''}
                      onChange={(e) =>
                        setApprovedAmounts((prev) => ({ ...prev, [b.id]: e.target.value }))
                      }
                      placeholder={`Approve ETB (default ${b.requestedAmount})`}
                      className="px-2.5 py-1 text-xs border border-gray-300 rounded-lg w-52"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === b.id}
                        onClick={() => handleBudgetReview(b, 'approve')}
                        className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium rounded-lg bg-green-600 text-white hover:bg-green-700"
                      >
                        <Check className="h-4 w-4" />
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === b.id}
                        onClick={() => setRejectingId(b.id)}
                        className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium rounded-lg bg-red-600 text-white hover:bg-red-700"
                      >
                        <X className="h-4 w-4" />
                        Reject
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
