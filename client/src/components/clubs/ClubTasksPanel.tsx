import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, CheckSquare, Plus, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ApiError, apiRequest } from '../../lib/apiClient';
import type { ClubTaskItem, TaskStatus } from '../../types/communication';
import type { ClubMembershipsResponse } from '../../types/memberships';

interface ClubTasksPanelProps {
  clubId: string;
  canManage: boolean;
}

const COLUMNS: Array<{ status: TaskStatus; label: string; color: string }> = [
  { status: 'todo', label: 'To Do', color: 'border-gray-200 bg-gray-50' },
  { status: 'in_progress', label: 'In Progress', color: 'border-blue-200 bg-blue-50/40' },
  { status: 'completed', label: 'Completed', color: 'border-green-200 bg-green-50/40' },
];

export function ClubTasksPanel({ clubId, canManage }: ClubTasksPanelProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [saving, setSaving] = useState(false);

  const { data: tasksData, isLoading } = useQuery<{ tasks: ClubTaskItem[] }>({
    queryKey: ['club-tasks', clubId],
    queryFn: () => apiRequest<{ tasks: ClubTaskItem[] }>(`/api/clubs/${clubId}/tasks`),
  });

  const { data: membersData } = useQuery<ClubMembershipsResponse>({
    queryKey: ['club-memberships', clubId, 'active'],
    queryFn: () =>
      apiRequest<ClubMembershipsResponse>(`/api/clubs/${clubId}/memberships?status=active`),
    enabled: canManage && modalOpen,
  });

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast('Task title is required', 'error');
      return;
    }

    setSaving(true);
    try {
      await apiRequest(`/api/clubs/${clubId}/tasks`, {
        method: 'POST',
        body: {
          title: title.trim(),
          description: description.trim() || undefined,
          assignedTo: assignedTo || undefined,
          dueDate: dueDate || undefined,
        },
      });
      showToast('Task created', 'success');
      setTitle('');
      setDescription('');
      setAssignedTo('');
      setDueDate('');
      setModalOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['club-tasks', clubId] });
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to create task', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (taskId: string, status: TaskStatus) => {
    try {
      await apiRequest(`/api/clubs/${clubId}/tasks/${taskId}`, {
        method: 'PATCH',
        body: { status },
      });
      showToast('Task status updated', 'success');
      await queryClient.invalidateQueries({ queryKey: ['club-tasks', clubId] });
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to update task', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-gray-200 p-5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CheckSquare className="h-5 w-5 text-blue-600" />
          <div>
            <h2 className="text-base font-semibold text-gray-900">Club Tasks Board</h2>
            <p className="text-xs text-gray-500">
              Track work done across club initiatives (todo / in progress / completed).
            </p>
          </div>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            New Task
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="h-40 bg-gray-100 rounded-xl animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {COLUMNS.map((col) => {
            const colTasks = (tasksData?.tasks ?? []).filter((t) => t.status === col.status);
            return (
              <div key={col.status} className={`rounded-xl border p-4 space-y-3 ${col.color}`}>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-gray-900">{col.label}</h3>
                  <span className="text-xs font-medium text-gray-500 bg-white px-2 py-0.5 rounded-full border border-gray-200">
                    {colTasks.length}
                  </span>
                </div>

                {colTasks.length === 0 ? (
                  <p className="text-xs text-gray-400 py-4 text-center">No tasks</p>
                ) : (
                  <div className="space-y-2.5">
                    {colTasks.map((task) => {
                      const canUpdate = canManage || task.assignedTo === user?.id;
                      return (
                        <div
                          key={task.id}
                          className="bg-white rounded-lg border border-gray-200 p-3.5 shadow-sm space-y-2"
                        >
                          <div className="font-medium text-sm text-gray-900">{task.title}</div>
                          {task.description && (
                            <p className="text-xs text-gray-600">{task.description}</p>
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500 pt-1">
                            <span>{task.assignedToName ? `Assignee: ${task.assignedToName}` : 'Unassigned'}</span>
                            {task.dueDate && (
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                {task.dueDate.slice(0, 10)}
                              </span>
                            )}
                          </div>
                          {canUpdate && (
                            <select
                              value={task.status}
                              onChange={(e) =>
                                handleStatusChange(task.id, e.target.value as TaskStatus)
                              }
                              className="w-full mt-1 px-2 py-1 text-xs border border-gray-300 rounded bg-white"
                              aria-label={`Change status for ${task.title}`}
                            >
                              <option value="todo">To Do</option>
                              <option value="in_progress">In Progress</option>
                              <option value="completed">Completed</option>
                            </select>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-white rounded-xl border border-gray-200 shadow-xl max-w-md w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">Create Club Task</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-gray-400 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Assign To</label>
                  <select
                    value={assignedTo}
                    onChange={(e) => setAssignedTo(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
                  >
                    <option value="">Unassigned</option>
                    {membersData?.memberships.map((m) => (
                      <option key={m.userId} value={m.userId}>
                        {m.user.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving ? 'Creating...' : 'Create Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
