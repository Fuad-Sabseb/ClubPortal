import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Calendar,
  Check,
  Clock,
  Megaphone,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError, apiRequest } from '../lib/apiClient';
import type { ClubsListResponse } from '../types/clubs';
import type { AnnouncementsListResponse } from '../types/communication';
import type { EventsListResponse } from '../types/events';
import type { BudgetRequestItem, ClubTransactionsResponse } from '../types/finance';
import type { ClubMembershipsResponse } from '../types/memberships';

export function DashboardPage() {
  const { user, memberships, activeClubCount, isClubLeader } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const isAdmin = user?.role === 'student_union_admin';
  const isAdvisor = user?.role === 'faculty_advisor';
  const primaryLedClub = memberships.find(
    (m) => m.status === 'active' && m.clubRole !== 'member'
  );

  const { data: clubsData } = useQuery<ClubsListResponse>({
    queryKey: ['clubs', 'dashboard'],
    queryFn: () => apiRequest<ClubsListResponse>('/api/clubs?limit=50'),
  });

  const { data: eventsData } = useQuery<EventsListResponse>({
    queryKey: ['events', 'dashboard'],
    queryFn: () => apiRequest<EventsListResponse>('/api/events?limit=10'),
  });

  const { data: announcementsData } = useQuery<AnnouncementsListResponse>({
    queryKey: ['announcements', 'dashboard'],
    queryFn: () => apiRequest<AnnouncementsListResponse>('/api/announcements?limit=8'),
  });

  // Club Leader queries
  const { data: leaderMembersData } = useQuery<ClubMembershipsResponse>({
    queryKey: ['club-memberships', primaryLedClub?.clubId, 'dashboard'],
    queryFn: () =>
      apiRequest<ClubMembershipsResponse>(`/api/clubs/${primaryLedClub!.clubId}/memberships`),
    enabled: Boolean(primaryLedClub),
  });

  const { data: leaderTxData } = useQuery<ClubTransactionsResponse>({
    queryKey: ['transactions', primaryLedClub?.clubId, 'dashboard'],
    queryFn: () =>
      apiRequest<ClubTransactionsResponse>(`/api/clubs/${primaryLedClub!.clubId}/transactions`),
    enabled: Boolean(primaryLedClub),
  });

  // Advisor / Admin queries
  const { data: pendingEventsData } = useQuery<EventsListResponse>({
    queryKey: ['events', 'pending_advisor', 'dashboard'],
    queryFn: () => apiRequest<EventsListResponse>('/api/events?status=pending_advisor&limit=20'),
    enabled: isAdmin || isAdvisor,
  });

  const { data: pendingBudgetsData } = useQuery<{ budgets: BudgetRequestItem[] }>({
    queryKey: ['budgets', 'pending_advisor', 'dashboard'],
    queryFn: () => apiRequest<{ budgets: BudgetRequestItem[] }>('/api/budgets?status=pending_advisor'),
    enabled: isAdmin || isAdvisor,
  });

  const handleQuickMemberReview = async (
    clubId: string,
    membershipId: string,
    decision: 'approve' | 'reject'
  ) => {
    try {
      await apiRequest(`/api/clubs/${clubId}/memberships/${membershipId}/review`, {
        method: 'PATCH',
        body: { decision },
      });
      showToast(`Membership ${decision}d`, decision === 'approve' ? 'success' : 'info');
      await queryClient.invalidateQueries({ queryKey: ['club-memberships', clubId] });
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Review failed', 'error');
    }
  };

  if (!user) return null;

  const pendingMembers = (leaderMembersData?.memberships ?? []).filter(
    (m) => m.status === 'pending'
  );
  const activeLeaderMembers = (leaderMembersData?.memberships ?? []).filter(
    (m) => m.status === 'active'
  );

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-6">
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Welcome back, {user.fullName}
          </h1>
          <p className="mt-1 text-sm text-gray-600 capitalize">
            Role: {user.role.replace(/_/g, ' ')}
            {primaryLedClub ? ` · ${primaryLedClub.clubName} (${primaryLedClub.clubRole.replace('_', ' ')})` : ''}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(isAdmin || isAdvisor) && (
            <Link
              to="/approvals"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
            >
              <ShieldCheck className="h-4 w-4" />
              Approvals Queue
            </Link>
          )}
          <Link
            to="/events"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
          >
            <Calendar className="h-4 w-4" />
            Event Calendar
          </Link>
        </div>
      </div>

      {/* Club Leader KPI Summary Bar (PDF §3.5.5.2) */}
      {isClubLeader && primaryLedClub && (
        <section className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <div className="flex items-center justify-between text-xs font-medium text-gray-500">
                <span>Total Members</span>
                <Users className="h-4 w-4 text-blue-600" />
              </div>
              <div className="mt-2 text-2xl font-bold text-gray-900">
                {activeLeaderMembers.length}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <div className="flex items-center justify-between text-xs font-medium text-gray-500">
                <span>Pending Requests</span>
                <Clock className="h-4 w-4 text-amber-600" />
              </div>
              <div className="mt-2 text-2xl font-bold text-amber-700">
                {pendingMembers.length}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <div className="flex items-center justify-between text-xs font-medium text-gray-500">
                <span>Upcoming Events</span>
                <Calendar className="h-4 w-4 text-green-600" />
              </div>
              <div className="mt-2 text-2xl font-bold text-gray-900">
                {(eventsData?.data ?? []).filter((e) => e.clubId === primaryLedClub.clubId).length}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <div className="flex items-center justify-between text-xs font-medium text-gray-500">
                <span>Remaining Budget</span>
                <Wallet className="h-4 w-4 text-purple-600" />
              </div>
              <div className="mt-2 text-2xl font-bold text-gray-900">
                {(leaderTxData?.summary.balance ?? 0).toLocaleString()} ETB
              </div>
            </div>
          </div>

          {/* Split View: Pending Action Items + Recent Announcements */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-gray-900">
                  Pending Action Items ({pendingMembers.length})
                </h2>
                <Link
                  to={`/clubs/${primaryLedClub.clubSlug}`}
                  className="text-xs font-medium text-blue-600 hover:underline"
                >
                  Open Club
                </Link>
              </div>
              {pendingMembers.length === 0 ? (
                <p className="text-sm text-gray-500 py-4">No pending membership requests.</p>
              ) : (
                <div className="divide-y divide-gray-100">
                  {pendingMembers.slice(0, 5).map((m) => (
                    <div key={m.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-medium text-gray-900">{m.user.fullName}</div>
                        <div className="text-xs text-gray-500">{m.user.studentId ?? m.user.email}</div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleQuickMemberReview(primaryLedClub.clubId, m.id, 'approve')
                          }
                          className="p-1.5 rounded bg-green-600 text-white hover:bg-green-700"
                          title="Approve"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleQuickMemberReview(primaryLedClub.clubId, m.id, 'reject')
                          }
                          className="p-1.5 rounded bg-red-600 text-white hover:bg-red-700"
                          title="Reject"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-3">
              <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-blue-600" />
                Recent Activity &amp; Announcements
              </h2>
              {announcementsData?.data.length === 0 ? (
                <p className="text-sm text-gray-500 py-4">No recent announcements.</p>
              ) : (
                <div className="divide-y divide-gray-100">
                  {announcementsData?.data.slice(0, 5).map((a) => (
                    <div key={a.id} className="py-2.5">
                      <div className="text-sm font-medium text-gray-900">{a.title}</div>
                      <p className="text-xs text-gray-600 line-clamp-1">{a.body}</p>
                      <div className="text-[11px] text-gray-400 mt-0.5">
                        {a.clubName ?? 'JUSU'} · {new Date(a.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Student Union 20-Club Oversight Directory (PDF §3.5.5.3) */}
      {isAdmin && clubsData && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-blue-600" />
              <h2 className="text-base font-semibold text-gray-900">
                Student Union Oversight — All Registered Clubs ({clubsData.data.length})
              </h2>
            </div>
            <Link
              to="/reports"
              className="text-xs font-medium text-blue-600 hover:underline"
            >
              View Analytical Reports →
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-gray-500 uppercase bg-gray-50 border-y border-gray-200">
                <tr>
                  <th className="px-3 py-2">Club</th>
                  <th className="px-3 py-2">Category</th>
                  <th className="px-3 py-2">Faculty Advisor(s)</th>
                  <th className="px-3 py-2">Members</th>
                  <th className="px-3 py-2">Compliance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {clubsData.data.map((c) => (
                  <tr key={c.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2.5 font-medium">
                      <Link to={`/clubs/${c.slug}`} className="text-gray-900 hover:text-blue-600">
                        {c.name}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-gray-600">
                      {c.categoryName ?? 'General'}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-gray-600">
                      {c.advisors.length > 0
                        ? c.advisors.map((a) => a.fullName).join(', ')
                        : 'Unassigned'}
                    </td>
                    <td className="px-3 py-2.5 text-xs font-medium">{c.memberCount}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`px-2 py-0.5 text-xs font-medium rounded-full capitalize ${
                          c.complianceStatus === 'compliant'
                            ? 'bg-green-50 text-green-700'
                            : c.complianceStatus === 'pending_review'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {c.complianceStatus.replace('_', ' ')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Faculty Advisor / Student Summary */}
      {(isAdvisor || (user.role === 'student' && !isClubLeader)) && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {user.role === 'student' && (
            <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-2">
              <div className="text-xs font-medium text-gray-500">Active Club Memberships</div>
              <div className="text-3xl font-bold text-blue-700">{activeClubCount} / 5</div>
              <Link to="/my-clubs" className="text-xs font-medium text-blue-600 hover:underline block pt-1">
                Manage My Clubs →
              </Link>
            </div>
          )}

          {isAdvisor && (
            <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-2">
              <div className="text-xs font-medium text-gray-500">Pending Approvals</div>
              <div className="text-3xl font-bold text-amber-700">
                {(pendingEventsData?.data.length ?? 0) + (pendingBudgetsData?.budgets.length ?? 0)}
              </div>
              <Link to="/approvals" className="text-xs font-medium text-blue-600 hover:underline block pt-1">
                Review Queue →
              </Link>
            </div>
          )}

          <div className="md:col-span-2 bg-white rounded-xl border border-gray-200 p-6 space-y-3">
            <h2 className="text-base font-semibold text-gray-900">Upcoming Campus Events</h2>
            {eventsData?.data.length === 0 ? (
              <p className="text-sm text-gray-500">No upcoming events scheduled.</p>
            ) : (
              <div className="divide-y divide-gray-100">
                {eventsData?.data.slice(0, 4).map((ev) => (
                  <Link
                    key={ev.id}
                    to={`/events/${ev.id}`}
                    className="py-2.5 flex items-center justify-between gap-4 hover:bg-gray-50 px-2 rounded"
                  >
                    <div>
                      <div className="text-sm font-medium text-gray-900">{ev.title}</div>
                      <div className="text-xs text-gray-500">{ev.clubName}</div>
                    </div>
                    <span className="text-xs text-gray-500 shrink-0">
                      {new Date(ev.startTime).toLocaleDateString()}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
