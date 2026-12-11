import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  List,
  MapPin,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { EventFormModal } from '../components/events/EventFormModal';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/apiClient';
import type { ClubsListResponse } from '../types/clubs';
import type { EventStatus, EventsListResponse } from '../types/events';

const STATUS_BADGE: Record<EventStatus, string> = {
  draft: 'bg-gray-100 text-gray-700 border-gray-200',
  pending_advisor: 'bg-amber-50 text-amber-700 border-amber-200',
  pending_union: 'bg-purple-50 text-purple-700 border-purple-200',
  approved: 'bg-green-50 text-green-700 border-green-200',
  rejected: 'bg-red-50 text-red-700 border-red-200',
  cancelled: 'bg-gray-100 text-gray-500 border-gray-200',
};

export function EventsPage() {
  const { isClubLeader } = useAuth();
  const queryClient = useQueryClient();

  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [search, setSearch] = useState('');
  const [clubId, setClubId] = useState('');
  const [majorOnly, setMajorOnly] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [calendarDate, setCalendarDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const { data: clubsData } = useQuery<ClubsListResponse>({
    queryKey: ['clubs', 'all-for-filter'],
    queryFn: () => apiRequest<ClubsListResponse>('/api/clubs?limit=50', { skipAuth: true }),
  });

  const queryString = useMemo(() => {
    const p = new URLSearchParams();
    if (search.trim()) p.set('search', search.trim());
    if (clubId) p.set('clubId', clubId);
    if (majorOnly) p.set('isMajor', 'true');
    p.set('limit', '50');
    return p.toString();
  }, [search, clubId, majorOnly]);

  const { data, isLoading, isError } = useQuery<EventsListResponse>({
    queryKey: ['events', queryString],
    queryFn: () => apiRequest<EventsListResponse>(`/api/events?${queryString}`),
  });

  const calendarDays = useMemo(() => {
    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: Array<{ day: number | null; dateKey: string | null }> = [];
    for (let i = 0; i < firstDay; i++) cells.push({ day: null, dateKey: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, dateKey: key });
    }
    return cells;
  }, [calendarDate]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, EventsListResponse['data']>();
    for (const ev of data?.data ?? []) {
      const d = new Date(ev.startTime);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const list = map.get(key) ?? [];
      list.push(ev);
      map.set(key, list);
    }
    return map;
  }, [data]);

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Event Calendar &amp; Schedule</h1>
          <p className="mt-1 text-sm text-gray-600">
            Discover upcoming club activities, workshops, and major campus events.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-gray-300 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md ${
                viewMode === 'list' ? 'bg-blue-600 text-white' : 'text-gray-700 hover:bg-gray-50'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              List
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md ${
                viewMode === 'calendar'
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-700 hover:bg-gray-50'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              Calendar
            </button>
          </div>

          {isClubLeader && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Create Event
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search events by title or location..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500"
          />
        </div>

        <select
          value={clubId}
          onChange={(e) => setClubId(e.target.value)}
          className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
          aria-label="Filter by club"
        >
          <option value="">All Clubs</option>
          {clubsData?.data.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer px-2">
          <input
            type="checkbox"
            checked={majorOnly}
            onChange={(e) => setMajorOnly(e.target.checked)}
            className="rounded border-gray-300 text-blue-600"
          />
          Major Events Only
        </label>
      </div>

      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-44 bg-gray-200 rounded-xl animate-pulse" />
          ))}
        </div>
      )}

      {isError && (
        <div className="bg-white rounded-xl border border-red-200 p-6 text-sm text-red-600">
          Failed to load events.
        </div>
      )}

      {!isLoading && !isError && viewMode === 'list' && (
        <>
          {data?.data.length === 0 ? (
            <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-sm text-gray-600">
              No events found matching your filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {data?.data.map((ev) => (
                <Link
                  key={ev.id}
                  to={`/events/${ev.id}`}
                  className="bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-md hover:border-blue-300 transition-all overflow-hidden flex flex-col"
                >
                  {ev.bannerUrl && (
                    <img
                      src={ev.bannerUrl}
                      alt={ev.title}
                      className="h-36 w-full object-cover border-b border-gray-100"
                    />
                  )}
                  <div className="p-5 flex-1 flex flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-medium text-blue-600 truncate">
                        {ev.clubName}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-medium rounded-full border capitalize shrink-0 ${
                          STATUS_BADGE[ev.status]
                        }`}
                      >
                        {ev.status.replace('_', ' ')}
                      </span>
                    </div>

                    <h2 className="mt-1.5 font-bold text-gray-900 text-base line-clamp-2">
                      {ev.title}
                    </h2>
                    <p className="mt-1 text-xs text-gray-600 line-clamp-2 flex-1">
                      {ev.description}
                    </p>

                    <div className="mt-4 pt-3 border-t border-gray-100 space-y-1.5 text-xs text-gray-500">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-gray-400" />
                        {new Date(ev.startTime).toLocaleString()}
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <MapPin className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                          {ev.location}
                        </span>
                        <span className="inline-flex items-center gap-1 font-medium text-gray-700">
                          <Users className="h-3.5 w-3.5 text-gray-400" />
                          {ev.rsvpCount}
                          {ev.capacity ? `/${ev.capacity}` : ''}
                        </span>
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </>
      )}

      {!isLoading && !isError && viewMode === 'calendar' && (
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">
              {calendarDate.toLocaleString('default', { month: 'long', year: 'numeric' })}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setCalendarDate(
                    new Date(calendarDate.getFullYear(), calendarDate.getMonth() - 1, 1)
                  )
                }
                className="p-1.5 rounded-lg border border-gray-300 hover:bg-gray-50"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setCalendarDate(
                    new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 1)
                  )
                }
                className="p-1.5 rounded-lg border border-gray-300 hover:bg-gray-50"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-px bg-gray-200 border border-gray-200 rounded-lg overflow-hidden">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="bg-gray-50 py-2 text-center text-xs font-semibold text-gray-600">
                {d}
              </div>
            ))}
            {calendarDays.map((cell, idx) => {
              const dayEvents = cell.dateKey ? eventsByDate.get(cell.dateKey) ?? [] : [];
              return (
                <div key={idx} className="bg-white min-h-[96px] p-2 space-y-1">
                  {cell.day && (
                    <div className="text-xs font-medium text-gray-500">{cell.day}</div>
                  )}
                  {dayEvents.map((ev) => (
                    <Link
                      key={ev.id}
                      to={`/events/${ev.id}`}
                      className="block px-1.5 py-0.5 text-[11px] font-medium rounded bg-blue-50 text-blue-700 hover:bg-blue-100 truncate"
                      title={ev.title}
                    >
                      {ev.title}
                    </Link>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <EventFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSaved={() => {
          void queryClient.invalidateQueries({ queryKey: ['events'] });
        }}
      />
    </div>
  );
}
