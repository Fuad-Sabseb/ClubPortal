import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileSearch } from 'lucide-react';
import { apiRequest } from '../lib/apiClient';
import type { AuditLogsResponse } from '../types/reports';

export function AuditLogsPage() {
  const [entityType, setEntityType] = useState('');
  const [page, setPage] = useState(1);

  const queryString = new URLSearchParams({
    page: String(page),
    limit: '25',
    ...(entityType ? { entityType } : {}),
  }).toString();

  const { data, isLoading, isError } = useQuery<AuditLogsResponse>({
    queryKey: ['audit-logs', queryString],
    queryFn: () => apiRequest<AuditLogsResponse>(`/api/audit-logs?${queryString}`),
  });

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-6">
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <FileSearch className="h-6 w-6 text-blue-600" />
          <div>
            <h1 className="text-2xl font-bold text-gray-900">System Audit Logs</h1>
            <p className="text-sm text-gray-600">
              Immutable trail of authentication, governance approvals, financial entries, and votes.
            </p>
          </div>
        </div>

        <select
          value={entityType}
          onChange={(e) => {
            setEntityType(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
          aria-label="Filter by entity type"
        >
          <option value="">All Entities</option>
          <option value="user">User / Auth</option>
          <option value="club">Club</option>
          <option value="membership">Membership</option>
          <option value="event">Event</option>
          <option value="budget_request">Budget Request</option>
          <option value="financial_transaction">Financial Transaction</option>
          <option value="election">Election</option>
          <option value="vote">Vote</option>
          <option value="announcement">Announcement</option>
          <option value="club_task">Club Task</option>
        </select>
      </div>

      {isLoading && <div className="h-48 bg-gray-200 rounded-xl animate-pulse" />}
      {isError && (
        <div className="bg-white rounded-xl border border-red-200 p-6 text-sm text-red-600">
          Failed to load audit logs.
        </div>
      )}

      {data && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-gray-500 uppercase bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.data.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                      No audit logs found.
                    </td>
                  </tr>
                ) : (
                  data.data.map((log) => (
                    <tr key={log.id} className="hover:bg-gray-50">
                      <td className="px-4 py-2.5 text-xs text-gray-500 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-xs">
                        <div className="font-medium text-gray-900">
                          {log.actorName ?? 'System'}
                        </div>
                        {log.actorEmail && (
                          <div className="text-gray-500">{log.actorEmail}</div>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="px-2 py-0.5 text-xs font-mono rounded bg-gray-100 text-gray-800">
                          {log.action}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-gray-600">
                        {log.entityType}
                        {log.entityId ? ` (${log.entityId.slice(0, 8)}…)` : ''}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-gray-500">
                        {log.ipAddress ?? '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-gray-200 flex items-center justify-between text-xs text-gray-600">
            <span>
              Page {data.pagination.page} · Total {data.pagination.total} entries
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1 rounded border border-gray-300 bg-white disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page * data.pagination.limit >= data.pagination.total}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 rounded border border-gray-300 bg-white disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
