import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Wallet } from 'lucide-react';
import { ClubFinancePanel } from '../components/finance/ClubFinancePanel';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/apiClient';
import type { ClubsListResponse } from '../types/clubs';

export function FinancePage() {
  const { user, memberships } = useAuth();
  const isAdminOrAdvisor =
    user?.role === 'student_union_admin' || user?.role === 'faculty_advisor';

  const ledClubs = memberships.filter(
    (m) => m.status === 'active' && m.clubRole !== 'member'
  );

  const { data: allClubsData } = useQuery<ClubsListResponse>({
    queryKey: ['clubs', 'finance-selector'],
    queryFn: () => apiRequest<ClubsListResponse>('/api/clubs?limit=50'),
    enabled: isAdminOrAdvisor,
  });

  const clubOptions = isAdminOrAdvisor
    ? (allClubsData?.data ?? []).map((c) => ({ id: c.id, name: c.name }))
    : ledClubs.map((m) => ({ id: m.clubId, name: m.clubName }));

  const [selectedClubId, setSelectedClubId] = useState('');

  useEffect(() => {
    if (!selectedClubId && clubOptions.length > 0) {
      setSelectedClubId(clubOptions[0].id);
    }
  }, [selectedClubId, clubOptions]);

  const canManage =
    user?.role === 'student_union_admin' ||
    ledClubs.some((m) => m.clubId === selectedClubId);

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-6">
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Wallet className="h-6 w-6 text-blue-600" />
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Budget &amp; Financial Tracker</h1>
            <p className="text-sm text-gray-600">
              Manage budget requests, record income/expenses with receipts, and submit semester reports.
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
          You must be a Club Leader, Assigned Faculty Advisor, or Student Union Admin to manage club finances.
        </div>
      ) : (
        <ClubFinancePanel clubId={selectedClubId} canManage={canManage} />
      )}
    </div>
  );
}
