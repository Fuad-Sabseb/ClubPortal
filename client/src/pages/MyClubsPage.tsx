import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, ExternalLink, LogOut, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError, apiRequest } from '../lib/apiClient';
import type { MembershipStatus } from '../types/auth';
import type { MyMembershipsResponse } from '../types/memberships';

const STATUS_BADGE: Record<MembershipStatus, string> = {
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  active: 'bg-green-50 text-green-700 border-green-200',
  rejected: 'bg-red-50 text-red-700 border-red-200',
  inactive: 'bg-gray-100 text-gray-600 border-gray-200',
};

export function MyClubsPage() {
  const { refreshMe } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<string>('');
  const [leavingClubId, setLeavingClubId] = useState<string | null>(null);

  const { data, isLoading, isError } = useQuery<MyMembershipsResponse>({
    queryKey: ['my-memberships', filter],
    queryFn: () =>
      apiRequest<MyMembershipsResponse>(
        `/api/memberships/my${filter ? `?status=${filter}` : ''}`
      ),
  });

  const handleLeave = async (clubId: string, clubName: string) => {
    setLeavingClubId(clubId);
    try {
      await apiRequest(`/api/clubs/${clubId}/memberships/leave`, { method: 'POST' });
      showToast(`Left ${clubName}`, 'info');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-memberships'] }),
        queryClient.invalidateQueries({ queryKey: ['clubs'] }),
        refreshMe(),
      ]);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to leave club', 'error');
    } finally {
      setLeavingClubId(null);
    }
  };

  const activeCount = data?.activeCount ?? 0;
  const maxAllowed = data?.maxAllowed ?? 5;
  const pct = Math.min(100, Math.round((activeCount / maxAllowed) * 100));

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-6">
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">My Clubs &amp; Memberships</h1>
          <p className="mt-1 text-sm text-gray-600">
            Track your active memberships, pending join requests, and club roles.
          </p>
        </div>
        <div className="w-full sm:w-56">
          <div className="flex items-center justify-between text-xs font-medium mb-1.5">
            <span className="text-gray-600">Active Club Limit (BR-3)</span>
            <span className={activeCount >= maxAllowed ? 'text-red-600' : 'text-blue-700'}>
              {activeCount} / {maxAllowed}
            </span>
          </div>
          <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all ${
                activeCount >= maxAllowed ? 'bg-red-500' : 'bg-blue-600'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { label: 'All', value: '' },
            { label: 'Active', value: 'active' },
            { label: 'Pending', value: 'pending' },
            { label: 'Rejected', value: 'rejected' },
            { label: 'Inactive', value: 'inactive' },
          ].map((tab) => (
            <button
              key={tab.value || 'all'}
              type="button"
              onClick={() => setFilter(tab.value)}
              className={`px-3.5 py-1.5 text-sm font-medium rounded-lg border transition-colors ${
                filter === tab.value
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <Link
          to="/"
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
        >
          <Users className="h-4 w-4" />
          Browse Clubs
        </Link>
      </div>

      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-32 bg-gray-200 rounded-xl animate-pulse" />
          ))}
        </div>
      )}

      {isError && (
        <div className="bg-white rounded-xl border border-red-200 p-6 text-sm text-red-600">
          Failed to load memberships.
        </div>
      )}

      {!isLoading && !isError && data?.memberships.length === 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center space-y-3">
          <p className="text-sm text-gray-600">No memberships found for this filter.</p>
          <Link
            to="/"
            className="inline-block px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
          >
            Discover JUSU Clubs
          </Link>
        </div>
      )}

      {!isLoading && !isError && data && data.memberships.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.memberships.map((m) => (
            <div
              key={m.id}
              className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start gap-4">
                <div className="h-14 w-14 rounded-lg bg-gray-100 border border-gray-200 flex items-center justify-center overflow-hidden shrink-0">
                  {m.clubLogoUrl ? (
                    <img
                      src={m.clubLogoUrl}
                      alt={m.clubName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Building2 className="h-6 w-6 text-gray-400" />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      to={`/clubs/${m.clubSlug}`}
                      className="font-semibold text-gray-900 hover:text-blue-600 truncate"
                    >
                      {m.clubName}
                    </Link>
                    <span
                      className={`px-2 py-0.5 text-xs font-medium rounded-full border capitalize shrink-0 ${
                        STATUS_BADGE[m.status]
                      }`}
                    >
                      {m.status}
                    </span>
                  </div>

                  <p className="text-xs text-gray-500 mt-1">
                    Role:{' '}
                    <span className="font-medium text-gray-700 capitalize">
                      {m.clubRole.replace('_', ' ')}
                    </span>
                    {m.categoryName ? ` · ${m.categoryName}` : ''}
                  </p>

                  {m.rejectionReason && m.status === 'rejected' && (
                    <p className="mt-2 text-xs text-red-600 bg-red-50 px-2.5 py-1.5 rounded">
                      Reason: {m.rejectionReason}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-gray-100">
                <Link
                  to={`/clubs/${m.clubSlug}`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                >
                  Open Club
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>

                {m.status === 'active' && (
                  <button
                    type="button"
                    disabled={leavingClubId === m.clubId}
                    onClick={() => handleLeave(m.clubId, m.clubName)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-60"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    {leavingClubId === m.clubId ? 'Leaving...' : 'Leave Club'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
