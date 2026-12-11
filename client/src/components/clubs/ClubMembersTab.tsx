import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Search, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ApiError, apiRequest } from '../../lib/apiClient';
import type { ClubRole, MembershipStatus } from '../../types/auth';
import type { ClubMembershipRecord, ClubMembershipsResponse } from '../../types/memberships';

interface ClubMembersTabProps {
  clubId: string;
  canReview: boolean;
  canAssignRoles: boolean;
}

const STATUS_BADGE: Record<MembershipStatus, string> = {
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  active: 'bg-green-50 text-green-700 border-green-200',
  rejected: 'bg-red-50 text-red-700 border-red-200',
  inactive: 'bg-gray-100 text-gray-600 border-gray-200',
};

const CLUB_ROLES: ClubRole[] = [
  'member',
  'president',
  'vice_president',
  'secretary',
  'treasurer',
];

export function ClubMembersTab({ clubId, canReview, canAssignRoles }: ClubMembersTabProps) {
  const { refreshMe } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const queryParams = useMemo(() => {
    const p = new URLSearchParams();
    if (statusFilter) p.set('status', statusFilter);
    if (roleFilter) p.set('role', roleFilter);
    if (search.trim()) p.set('search', search.trim());
    return p.toString();
  }, [statusFilter, roleFilter, search]);

  const { data, isLoading, isError } = useQuery<ClubMembershipsResponse>({
    queryKey: ['club-memberships', clubId, queryParams],
    queryFn: () =>
      apiRequest<ClubMembershipsResponse>(
        `/api/clubs/${clubId}/memberships${queryParams ? `?${queryParams}` : ''}`
      ),
  });

  const handleReview = async (
    membership: ClubMembershipRecord,
    decision: 'approve' | 'reject',
    reason?: string
  ) => {
    setBusyId(membership.id);
    try {
      await apiRequest(`/api/clubs/${clubId}/memberships/${membership.id}/review`, {
        method: 'PATCH',
        body: { decision, rejectionReason: reason?.trim() || undefined },
      });
      showToast(
        decision === 'approve'
          ? `Approved ${membership.user.fullName}`
          : `Rejected ${membership.user.fullName}`,
        decision === 'approve' ? 'success' : 'info'
      );
      setRejectingId(null);
      setRejectionReason('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['club-memberships', clubId] }),
        queryClient.invalidateQueries({ queryKey: ['club'] }),
        refreshMe(),
      ]);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Review action failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRoleChange = async (membershipId: string, clubRole: ClubRole) => {
    setBusyId(membershipId);
    try {
      await apiRequest(`/api/clubs/${clubId}/memberships/${membershipId}/role`, {
        method: 'PATCH',
        body: { clubRole },
      });
      showToast('Club role updated', 'success');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['club-memberships', clubId] }),
        refreshMe(),
      ]);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to update role', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { label: 'All', value: '' },
            { label: 'Pending', value: 'pending' },
            { label: 'Active', value: 'active' },
            { label: 'Rejected', value: 'rejected' },
            { label: 'Inactive', value: 'inactive' },
          ].map((tab) => (
            <button
              key={tab.value || 'all'}
              type="button"
              onClick={() => setStatusFilter(tab.value)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                statusFilter === tab.value
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-gray-300 rounded-lg bg-white"
            aria-label="Filter by role"
          >
            <option value="">All Roles</option>
            {CLUB_ROLES.map((r) => (
              <option key={r} value={r}>
                {r.replace('_', ' ')}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="h-3.5 w-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search member..."
              className="pl-8 pr-3 py-1.5 text-xs border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>
      </div>

      {isLoading && <div className="h-32 bg-gray-100 rounded-lg animate-pulse" />}
      {isError && (
        <p className="text-sm text-red-600">Unable to load club memberships.</p>
      )}

      {!isLoading && !isError && data?.memberships.length === 0 && (
        <p className="text-sm text-gray-500 py-6 text-center">
          No memberships match the selected filters.
        </p>
      )}

      {!isLoading && !isError && data && data.memberships.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-gray-500 uppercase bg-gray-50 border-y border-gray-200">
              <tr>
                <th className="px-3 py-2.5">Student</th>
                <th className="px-3 py-2.5">Student ID</th>
                <th className="px-3 py-2.5">Role</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Motivation / Notes</th>
                {canReview && <th className="px-3 py-2.5 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {data.memberships.map((m) => (
                <tr key={m.id} className="hover:bg-gray-50">
                  <td className="px-3 py-3">
                    <div className="font-medium text-gray-900">{m.user.fullName}</div>
                    <div className="text-xs text-gray-500">{m.user.email}</div>
                  </td>
                  <td className="px-3 py-3 text-xs text-gray-600">
                    {m.user.studentId ?? 'N/A'}
                  </td>
                  <td className="px-3 py-3">
                    {canAssignRoles && m.status === 'active' ? (
                      <select
                        value={m.clubRole}
                        disabled={busyId === m.id}
                        onChange={(e) => handleRoleChange(m.id, e.target.value as ClubRole)}
                        className="px-2 py-1 text-xs border border-gray-300 rounded bg-white capitalize"
                      >
                        {CLUB_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r.replace('_', ' ')}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-xs capitalize text-gray-700">
                        {m.clubRole.replace('_', ' ')}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={`inline-block px-2 py-0.5 text-xs font-medium rounded-full border capitalize ${
                        STATUS_BADGE[m.status]
                      }`}
                    >
                      {m.status}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-xs text-gray-600 max-w-xs">
                    {m.motivation || m.rejectionReason || '—'}
                  </td>
                  {canReview && (
                    <td className="px-3 py-3 text-right">
                      {m.status === 'pending' ? (
                        rejectingId === m.id ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <input
                              type="text"
                              value={rejectionReason}
                              onChange={(e) => setRejectionReason(e.target.value)}
                              placeholder="Reason (optional)"
                              className="px-2 py-1 text-xs border border-gray-300 rounded w-36"
                            />
                            <button
                              type="button"
                              disabled={busyId === m.id}
                              onClick={() => handleReview(m, 'reject', rejectionReason)}
                              className="px-2.5 py-1 text-xs font-medium rounded bg-red-600 text-white hover:bg-red-700"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingId(null);
                                setRejectionReason('');
                              }}
                              className="px-2 py-1 text-xs rounded border border-gray-300 text-gray-600 hover:bg-gray-100"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === m.id}
                              onClick={() => handleReview(m, 'approve')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded bg-green-600 text-white hover:bg-green-700"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={busyId === m.id}
                              onClick={() => setRejectingId(m.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded bg-red-600 text-white hover:bg-red-700"
                            >
                              <X className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </div>
                        )
                      ) : (
                        <span className="text-xs text-gray-400">—</span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
