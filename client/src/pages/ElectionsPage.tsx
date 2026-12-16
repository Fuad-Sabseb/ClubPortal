import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Vote } from 'lucide-react';
import { ClubElectionsPanel } from '../components/elections/ClubElectionsPanel';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/apiClient';
import type { ClubsListResponse } from '../types/clubs';

export function ElectionsPage() {
  const { user, memberships } = useAuth();
  const isAdminOrAdvisor =
    user?.role === 'student_union_admin' || user?.role === 'faculty_advisor';

  const activeMemberships = memberships.filter((m) => m.status === 'active');

  const { data: allClubsData } = useQuery<ClubsListResponse>({
    queryKey: ['clubs', 'elections-selector'],
    queryFn: () => apiRequest<ClubsListResponse>('/api/clubs?limit=50'),
    enabled: isAdminOrAdvisor,
  });

  const clubOptions = isAdminOrAdvisor
    ? (allClubsData?.data ?? []).map((c) => ({ id: c.id, name: c.name }))
    : activeMemberships.map((m) => ({ id: m.clubId, name: m.clubName }));

  const [selectedClubId, setSelectedClubId] = useState('');

  useEffect(() => {
    if (!selectedClubId && clubOptions.length > 0) {
      setSelectedClubId(clubOptions[0].id);
    }
  }, [selectedClubId, clubOptions]);

  const currentMem = activeMemberships.find((m) => m.clubId === selectedClubId);
  const isClubLeader = Boolean(currentMem && currentMem.clubRole !== 'member');
  const canManage = user?.role === 'student_union_admin' || isClubLeader;
  const canValidate = canManage || user?.role === 'faculty_advisor';
  const isActiveMember = Boolean(currentMem);

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-6">
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Vote className="h-6 w-6 text-blue-600" />
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Club Elections &amp; Voting</h1>
            <p className="text-sm text-gray-600">
              Participate in democratic club leadership elections (BR-6, BR-10).
            </p>
          </div>
        </div>

        {clubOptions.length > 0 && (
          <select
            value={selectedClubId}
            onChange={(e) => setSelectedClubId(e.target.value)}
            className="px-3.5 py-2 text-sm border border-gray-300 rounded-lg bg-white"
            aria-label="Select club"
          >
            {clubOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {!selectedClubId ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-sm text-gray-600">
          Join a club as an active member to view and vote in its elections.
        </div>
      ) : (
        <ClubElectionsPanel
          clubId={selectedClubId}
          canManage={canManage}
          canValidate={canValidate}
          isActiveMember={isActiveMember}
        />
      )}
    </div>
  );
}
