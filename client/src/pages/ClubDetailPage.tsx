import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Building2,
  Edit3,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { AdvisorAssignmentModal } from '../components/clubs/AdvisorAssignmentModal';
import { ClubFormModal } from '../components/clubs/ClubFormModal';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/apiClient';
import type { ClubDetailResponse } from '../types/clubs';

type ClubTab = 'overview' | 'events' | 'members' | 'finance' | 'elections' | 'tasks';

export function ClubDetailPage() {
  const { idOrSlug } = useParams<{ idOrSlug: string }>();
  const { user, memberships } = useAuth();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<ClubTab>('overview');
  const [editOpen, setEditOpen] = useState(false);
  const [advisorsOpen, setAdvisorsOpen] = useState(false);

  const { data, isLoading, isError } = useQuery<ClubDetailResponse>({
    queryKey: ['club', idOrSlug],
    queryFn: () => apiRequest<ClubDetailResponse>(`/api/clubs/${idOrSlug}`),
    enabled: Boolean(idOrSlug),
  });

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto p-6 space-y-4">
        <div className="h-40 bg-gray-200 rounded-xl animate-pulse" />
        <div className="h-64 bg-gray-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="max-w-3xl mx-auto p-6">
        <div className="bg-white rounded-xl border border-red-200 p-8 text-center">
          <p className="text-sm text-red-600 font-medium">Club not found or failed to load.</p>
          <Link
            to="/"
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Club Directory
          </Link>
        </div>
      </div>
    );
  }

  const { club, advisors, memberCount, myMembership } = data;
  const isAdmin = user?.role === 'student_union_admin';
  const isClubLeader = memberships.some(
    (m) => m.clubId === club.id && m.status === 'active' && m.clubRole !== 'member'
  );
  const canEditClub = isAdmin || isClubLeader;

  const tabs: Array<{ id: ClubTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'events', label: 'Events' },
    { id: 'members', label: 'Members' },
    { id: 'finance', label: 'Budget & Finance' },
    { id: 'elections', label: 'Elections' },
    { id: 'tasks', label: 'Tasks' },
  ];

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
      >
        <ArrowLeft className="h-4 w-4" />
        All JUSU Clubs
      </Link>

      {/* Club Header Card */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
        <div className="flex flex-col sm:flex-row sm:items-start gap-5">
          <div className="h-24 w-24 rounded-xl bg-gray-100 border border-gray-200 flex items-center justify-center overflow-hidden shrink-0">
            {club.logoUrl ? (
              <img src={club.logoUrl} alt={club.name} className="h-full w-full object-cover" />
            ) : (
              <Building2 className="h-10 w-10 text-gray-400" />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-gray-900">{club.name}</h1>
              {club.isUmbrella && (
                <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-blue-100 text-blue-800">
                  Umbrella Governing Body
                </span>
              )}
              {club.categoryName && (
                <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-gray-100 text-gray-700">
                  {club.categoryName}
                </span>
              )}
            </div>

            {club.mission && (
              <p className="mt-2 text-sm text-gray-700 font-medium">{club.mission}</p>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-gray-500">
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-4 w-4 text-gray-400" />
                {memberCount} active members
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-green-600" />
                Status: <span className="capitalize font-medium text-gray-700">{club.complianceStatus.replace('_', ' ')}</span>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            {myMembership && (
              <span className="px-3 py-2 text-xs font-semibold rounded-lg bg-green-50 text-green-700 border border-green-200 capitalize">
                {myMembership.status} ({myMembership.clubRole.replace('_', ' ')})
              </span>
            )}
            {canEditClub && (
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
              >
                <Edit3 className="h-4 w-4" />
                Edit Club
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => setAdvisorsOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
              >
                <UserCheck className="h-4 w-4" />
                Manage Advisors
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200 flex gap-6 overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`pb-3 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
              activeTab === tab.id
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 bg-white rounded-xl border border-gray-200 p-6 space-y-4">
            <h2 className="text-base font-semibold text-gray-900">About This Club</h2>
            <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-line">
              {club.description}
            </p>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
            <h2 className="text-base font-semibold text-gray-900">Faculty Advisors (BR-2)</h2>
            {advisors.length === 0 ? (
              <p className="text-xs text-amber-700 bg-amber-50 p-3 rounded-lg">
                No Faculty Advisor assigned yet.
              </p>
            ) : (
              <ul className="space-y-3">
                {advisors.map((adv) => (
                  <li key={adv.id} className="text-sm border-b border-gray-100 pb-2.5 last:border-0">
                    <div className="font-medium text-gray-900">{adv.fullName}</div>
                    <div className="text-xs text-gray-500">{adv.email}</div>
                    {adv.department && (
                      <div className="text-xs text-gray-400">{adv.department}</div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-600">
          The <strong className="capitalize">{activeTab}</strong> module will be connected in its upcoming implementation phase.
        </div>
      )}

      <ClubFormModal
        open={editOpen}
        initialClub={club}
        onClose={() => setEditOpen(false)}
        onSaved={() => {
          void queryClient.invalidateQueries({ queryKey: ['club', idOrSlug] });
          void queryClient.invalidateQueries({ queryKey: ['clubs'] });
        }}
      />

      <AdvisorAssignmentModal
        open={advisorsOpen}
        clubId={club.id}
        clubName={club.name}
        currentAdvisors={advisors}
        onClose={() => setAdvisorsOpen(false)}
        onUpdated={() => {
          void queryClient.invalidateQueries({ queryKey: ['club', idOrSlug] });
          void queryClient.invalidateQueries({ queryKey: ['clubs'] });
        }}
      />
    </div>
  );
}
