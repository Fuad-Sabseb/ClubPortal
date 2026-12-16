import { useEffect, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  Check,
  Clock,
  Plus,
  UserPlus,
  Vote,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useToast } from '../../context/ToastContext';
import { ApiError, apiRequest } from '../../lib/apiClient';
import type {
  ElectionDetailResponse,
  ElectionItem,
  ElectionPosition,
  ElectionResultsResponse,
  ElectionStatus,
} from '../../types/elections';

interface ClubElectionsPanelProps {
  clubId: string;
  canManage: boolean;
  canValidate: boolean;
  isActiveMember: boolean;
}

const POSITIONS: ElectionPosition[] = [
  'president',
  'vice_president',
  'secretary',
  'treasurer',
];

const STATUS_BADGE: Record<ElectionStatus, string> = {
  draft: 'bg-gray-100 text-gray-700 border-gray-200',
  nomination: 'bg-blue-50 text-blue-700 border-blue-200',
  voting: 'bg-green-50 text-green-700 border-green-200',
  closed: 'bg-amber-50 text-amber-700 border-amber-200',
  results_published: 'bg-purple-50 text-purple-700 border-purple-200',
};

const NEXT_STATUS: Partial<Record<ElectionStatus, { next: Exclude<ElectionStatus, 'draft'>; label: string }>> = {
  draft: { next: 'nomination', label: 'Open Nominations' },
  nomination: { next: 'voting', label: 'Open Voting' },
  voting: { next: 'closed', label: 'Close Voting' },
  closed: { next: 'results_published', label: 'Publish Results' },
};

export function ClubElectionsPanel({
  clubId,
  canManage,
  canValidate,
  isActiveMember,
}: ClubElectionsPanelProps) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [selectedId, setSelectedId] = useState<string>('');
  const [createOpen, setCreateOpen] = useState(false);
  const [nominateOpen, setNominateOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // Create form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [nomStart, setNomStart] = useState('');
  const [nomEnd, setNomEnd] = useState('');
  const [voteStart, setVoteStart] = useState('');
  const [voteEnd, setVoteEnd] = useState('');

  // Nominate form state
  const [nomPosition, setNomPosition] = useState<ElectionPosition>('president');
  const [manifesto, setManifesto] = useState('');

  const { data: listData, isLoading: loadingList } = useQuery<{
    elections: ElectionItem[];
  }>({
    queryKey: ['club-elections', clubId],
    queryFn: () =>
      apiRequest<{ elections: ElectionItem[] }>(`/api/clubs/${clubId}/elections`),
  });

  useEffect(() => {
    if (listData?.elections.length && !selectedId) {
      setSelectedId(listData.elections[0].id);
    }
  }, [listData, selectedId]);

  const { data: detailData, isLoading: loadingDetail } = useQuery<ElectionDetailResponse>({
    queryKey: ['election-detail', selectedId],
    queryFn: () => apiRequest<ElectionDetailResponse>(`/api/elections/${selectedId}`),
    enabled: Boolean(selectedId),
  });

  const activeElection = detailData?.election;
  const showResults =
    activeElection &&
    (activeElection.status === 'results_published' ||
      activeElection.status === 'closed' ||
      canValidate);

  const { data: resultsData } = useQuery<ElectionResultsResponse>({
    queryKey: ['election-results', selectedId],
    queryFn: () => apiRequest<ElectionResultsResponse>(`/api/elections/${selectedId}/results`),
    enabled: Boolean(selectedId && showResults),
  });

  const handleCreateElection = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !nomStart || !nomEnd || !voteStart || !voteEnd) {
      showToast('Please fill in title and all timeline dates', 'error');
      return;
    }

    setBusy(true);
    try {
      const res = await apiRequest<{ election: ElectionItem }>(
        `/api/clubs/${clubId}/elections`,
        {
          method: 'POST',
          body: {
            title: title.trim(),
            description: description.trim() || undefined,
            nominationStart: new Date(nomStart).toISOString(),
            nominationEnd: new Date(nomEnd).toISOString(),
            votingStart: new Date(voteStart).toISOString(),
            votingEnd: new Date(voteEnd).toISOString(),
          },
        }
      );
      showToast('Election created', 'success');
      setSelectedId(res.election.id);
      setTitle('');
      setDescription('');
      setCreateOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['club-elections', clubId] });
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to create election', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAdvanceStatus = async (
    electionId: string,
    nextStatus: Exclude<ElectionStatus, 'draft'>
  ) => {
    setBusy(true);
    try {
      await apiRequest(`/api/elections/${electionId}/status`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      showToast(`Election moved to ${nextStatus.replace('_', ' ')}`, 'success');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['club-elections', clubId] }),
        queryClient.invalidateQueries({ queryKey: ['election-detail', electionId] }),
        queryClient.invalidateQueries({ queryKey: ['election-results', electionId] }),
      ]);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to update status', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleNominate = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeElection || manifesto.trim().length < 10) {
      showToast('Manifesto must be at least 10 characters', 'error');
      return;
    }
    setBusy(true);
    try {
      await apiRequest(`/api/elections/${activeElection.id}/nominate`, {
        method: 'POST',
        body: { position: nomPosition, manifesto: manifesto.trim() },
      });
      showToast('Nomination submitted for validation', 'success');
      setManifesto('');
      setNominateOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['election-detail', activeElection.id] });
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Nomination failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleValidateCandidate = async (
    candidateId: string,
    validationStatus: 'validated' | 'rejected'
  ) => {
    if (!activeElection) return;
    setBusy(true);
    try {
      await apiRequest(
        `/api/elections/${activeElection.id}/candidates/${candidateId}/validate`,
        {
          method: 'PATCH',
          body: { validationStatus },
        }
      );
      showToast(`Candidate ${validationStatus}`, validationStatus === 'validated' ? 'success' : 'info');
      await queryClient.invalidateQueries({ queryKey: ['election-detail', activeElection.id] });
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Validation failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleVote = async (position: ElectionPosition, candidateId: string) => {
    if (!activeElection) return;
    setBusy(true);
    try {
      await apiRequest(`/api/elections/${activeElection.id}/vote`, {
        method: 'POST',
        body: { position, candidateId },
      });
      showToast(`Vote cast for ${position.replace('_', ' ')}`, 'success');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['election-detail', activeElection.id] }),
        queryClient.invalidateQueries({ queryKey: ['election-results', activeElection.id] }),
      ]);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Vote failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Election Selector */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Vote className="h-5 w-5 text-blue-600" />
          {listData && listData.elections.length > 0 ? (
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="px-3 py-1.5 text-sm font-medium border border-gray-300 rounded-lg bg-white"
              aria-label="Select election"
            >
              {listData.elections.map((el) => (
                <option key={el.id} value={el.id}>
                  {el.title} ({el.status.replace('_', ' ')})
                </option>
              ))}
            </select>
          ) : (
            <span className="text-sm text-gray-600">No elections scheduled yet.</span>
          )}
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Create Election
          </button>
        )}
      </div>

      {(loadingList || loadingDetail) && (
        <div className="h-40 bg-gray-100 rounded-xl animate-pulse" />
      )}

      {activeElection && detailData && (
        <>
          {/* Timeline & Phase Banner (BR-10) */}
          <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-bold text-gray-900">{activeElection.title}</h2>
                  <span
                    className={`px-2.5 py-0.5 text-xs font-medium rounded-full border capitalize ${
                      STATUS_BADGE[activeElection.status]
                    }`}
                  >
                    {activeElection.status.replace('_', ' ')}
                  </span>
                </div>
                {activeElection.description && (
                  <p className="mt-1 text-sm text-gray-600">{activeElection.description}</p>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {isActiveMember && activeElection.status === 'nomination' && (
                  <button
                    type="button"
                    onClick={() => setNominateOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                  >
                    <UserPlus className="h-4 w-4" />
                    Nominate Myself
                  </button>
                )}

                {canManage && NEXT_STATUS[activeElection.status] && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleAdvanceStatus(
                        activeElection.id,
                        NEXT_STATUS[activeElection.status]!.next
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-60"
                  >
                    {NEXT_STATUS[activeElection.status]!.label}
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-gray-50 border border-gray-100 rounded-lg p-3.5 text-gray-600">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-blue-600 shrink-0" />
                <span>
                  <strong>Nomination:</strong>{' '}
                  {new Date(activeElection.nominationStart).toLocaleString()} –{' '}
                  {new Date(activeElection.nominationEnd).toLocaleString()}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-green-600 shrink-0" />
                <span>
                  <strong>Voting:</strong>{' '}
                  {new Date(activeElection.votingStart).toLocaleString()} –{' '}
                  {new Date(activeElection.votingEnd).toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          {/* Ballot & Candidate Validation by Position */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {POSITIONS.map((pos) => {
              const candidates = detailData.candidates.filter((c) => c.position === pos);
              const hasVoted = detailData.hasVotedPositions.includes(pos);

              return (
                <div key={pos} className="bg-white rounded-xl border border-gray-200 p-5 space-y-3">
                  <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                    <h3 className="font-semibold text-gray-900 capitalize">
                      {pos.replace('_', ' ')}
                    </h3>
                    {hasVoted && (
                      <span className="text-xs font-medium text-green-700 bg-green-50 px-2 py-0.5 rounded-full">
                        Voted
                      </span>
                    )}
                  </div>

                  {candidates.length === 0 ? (
                    <p className="text-xs text-gray-500">No candidates nominated for this position.</p>
                  ) : (
                    <div className="space-y-3">
                      {candidates.map((cand) => (
                        <div
                          key={cand.id}
                          className="border border-gray-100 rounded-lg p-3 bg-gray-50 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <div className="font-medium text-sm text-gray-900">
                                {cand.fullName ?? 'Candidate'}
                              </div>
                              {cand.studentId && (
                                <div className="text-[11px] text-gray-500">{cand.studentId}</div>
                              )}
                            </div>
                            <span
                              className={`px-2 py-0.5 text-[11px] font-medium rounded-full capitalize ${
                                cand.validationStatus === 'validated'
                                  ? 'bg-green-100 text-green-800'
                                  : cand.validationStatus === 'rejected'
                                    ? 'bg-red-100 text-red-800'
                                    : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {cand.validationStatus}
                            </span>
                          </div>

                          {cand.manifesto && (
                            <p className="text-xs text-gray-600">{cand.manifesto}</p>
                          )}

                          <div className="flex flex-wrap justify-end gap-1.5 pt-1">
                            {canValidate && cand.validationStatus === 'pending' && (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleValidateCandidate(cand.id, 'validated')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded bg-green-600 text-white hover:bg-green-700"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  Validate
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleValidateCandidate(cand.id, 'rejected')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded bg-red-600 text-white hover:bg-red-700"
                                >
                                  <X className="h-3.5 w-3.5" />
                                  Reject
                                </button>
                              </>
                            )}

                            {isActiveMember &&
                              activeElection.status === 'voting' &&
                              cand.validationStatus === 'validated' &&
                              !hasVoted && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleVote(pos, cand.id)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                                >
                                  <Vote className="h-3.5 w-3.5" />
                                  Vote
                                </button>
                              )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Results Breakdown */}
          {resultsData && Object.keys(resultsData.resultsByPosition).length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-5">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-purple-600" />
                <h3 className="text-base font-semibold text-gray-900">Election Results</h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {POSITIONS.map((pos) => {
                  const entries = resultsData.resultsByPosition[pos];
                  if (!entries || entries.length === 0) return null;
                  return (
                    <div key={pos} className="space-y-2">
                      <h4 className="text-sm font-medium text-gray-800 capitalize">
                        {pos.replace('_', ' ')}
                      </h4>
                      <div className="h-44 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={entries}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="fullName" tick={{ fontSize: 11 }} />
                            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                            <Tooltip />
                            <Bar dataKey="voteCount" fill="#2563eb" radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* Create Election Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="bg-white rounded-xl border border-gray-200 shadow-xl max-w-lg w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">Create Club Election</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1 text-gray-400 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateElection} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. 2026 Executive Committee Election"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Nomination Start
                  </label>
                  <input
                    type="datetime-local"
                    value={nomStart}
                    onChange={(e) => setNomStart(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Nomination End
                  </label>
                  <input
                    type="datetime-local"
                    value={nomEnd}
                    onChange={(e) => setNomEnd(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Voting Start
                  </label>
                  <input
                    type="datetime-local"
                    value={voteStart}
                    onChange={(e) => setVoteStart(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Voting End
                  </label>
                  <input
                    type="datetime-local"
                    value={voteEnd}
                    onChange={(e) => setVoteEnd(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {busy ? 'Creating...' : 'Create Election'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Self-Nomination Modal */}
      {nominateOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setNominateOpen(false)}
        >
          <div
            className="bg-white rounded-xl border border-gray-200 shadow-xl max-w-md w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">Candidate Self-Nomination</h3>
              <button
                type="button"
                onClick={() => setNominateOpen(false)}
                className="p-1 text-gray-400 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleNominate} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Position</label>
                <select
                  value={nomPosition}
                  onChange={(e) => setNomPosition(e.target.value as ElectionPosition)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white capitalize"
                >
                  {POSITIONS.map((p) => (
                    <option key={p} value={p}>
                      {p.replace('_', ' ')}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Manifesto (Min 10 characters)
                </label>
                <textarea
                  rows={4}
                  value={manifesto}
                  onChange={(e) => setManifesto(e.target.value)}
                  placeholder="Share your goals and vision for the club..."
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNominateOpen(false)}
                  className="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {busy ? 'Submitting...' : 'Submit Nomination'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
