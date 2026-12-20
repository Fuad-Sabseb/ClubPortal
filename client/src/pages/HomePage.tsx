import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Plus, Search, Sparkles, Users } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { ClubFormModal } from '../components/clubs/ClubFormModal';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/apiClient';
import type { Category, ClubsListResponse } from '../types/clubs';

export function HomePage() {
  const { user, activeClubCount } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [createOpen, setCreateOpen] = useState(false);

  const search = searchParams.get('search') ?? '';
  const selectedCategories = useMemo(() => {
    const raw = searchParams.get('category') ?? '';
    return raw ? raw.split(',').filter(Boolean) : [];
  }, [searchParams]);

  const { data: categoriesData } = useQuery<{ categories: Category[] }>({
    queryKey: ['categories'],
    queryFn: () => apiRequest<{ categories: Category[] }>('/api/categories', { skipAuth: true }),
  });

  const clubsQueryString = useMemo(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (selectedCategories.length > 0) params.set('category', selectedCategories.join(','));
    params.set('limit', '50');
    return params.toString();
  }, [search, selectedCategories]);

  const {
    data: clubsData,
    isLoading,
    isError,
  } = useQuery<ClubsListResponse>({
    queryKey: ['clubs', clubsQueryString],
    queryFn: () =>
      apiRequest<ClubsListResponse>(`/api/clubs?${clubsQueryString}`, { skipAuth: true }),
  });

  const toggleCategory = (slug: string) => {
    const next = selectedCategories.includes(slug)
      ? selectedCategories.filter((s) => s !== slug)
      : [...selectedCategories, slug];

    const params = new URLSearchParams(searchParams);
    if (next.length > 0) {
      params.set('category', next.join(','));
    } else {
      params.delete('category');
    }
    setSearchParams(params);
  };

  const clearFilters = () => {
    setSearchParams({});
  };

  return (
    <div>
      {/* Futuristic AI Hero Section */}
      <section className="relative overflow-hidden border-b border-cyan-500/20 py-14 px-6 text-center bg-slate-950/60 backdrop-blur-xl">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(6,182,212,0.18),transparent_60%)]" />
        <div className="relative max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-cyan-400/30 bg-cyan-500/10 text-cyan-300 text-xs font-medium mb-4">
            <Sparkles className="h-3.5 w-3.5" />
            Jimma University Students Union · Campus Club Network
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight bg-gradient-to-r from-cyan-200 via-white to-violet-300 bg-clip-text text-transparent">
            Find your community at Jimma University
          </h1>
          <p className="mt-3 text-base text-slate-400">
            Join one of our 20+ student-led organizations.
          </p>

          {user && (
            <div className="mt-5 inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-cyan-400/30 bg-cyan-500/10 text-cyan-300 text-xs font-medium shadow-[0_0_20px_rgba(6,182,212,0.15)]">
              Active Memberships: {activeClubCount} / 5
            </div>
          )}
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 lg:px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Filtering Rail (Figure 6 & §3.5.5.1) */}
          <aside className="lg:col-span-3">
            <div className="bg-white rounded-xl border border-gray-200 p-5 sticky top-20">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold text-gray-900">Categories</h2>
                {(selectedCategories.length > 0 || search) && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="text-xs font-medium text-blue-600 hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                {categoriesData?.categories.map((cat) => (
                  <label
                    key={cat.id}
                    className="flex items-center gap-2.5 text-sm text-gray-700 cursor-pointer hover:text-gray-900"
                  >
                    <input
                      type="checkbox"
                      checked={selectedCategories.includes(cat.slug)}
                      onChange={() => toggleCategory(cat.slug)}
                      className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>{cat.name}</span>
                  </label>
                ))}
              </div>
            </div>
          </aside>

          {/* Results Grid */}
          <div className="lg:col-span-9 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-md sm:hidden">
                <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    const params = new URLSearchParams(searchParams);
                    if (e.target.value) params.set('search', e.target.value);
                    else params.delete('search');
                    setSearchParams(params);
                  }}
                  placeholder="Search clubs..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-gray-300 rounded-lg"
                />
              </div>

              <div className="text-sm text-gray-600">
                {clubsData ? (
                  <>
                    Showing <span className="font-semibold text-gray-900">{clubsData.data.length}</span>{' '}
                    of {clubsData.pagination.total} clubs
                  </>
                ) : (
                  'Loading clubs...'
                )}
              </div>

              {user?.role === 'student_union_admin' && (
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                >
                  <Plus className="h-4 w-4" />
                  Register Club
                </button>
              )}
            </div>

            {isLoading && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="bg-white rounded-xl border border-gray-200 overflow-hidden animate-pulse"
                  >
                    <div className="h-40 bg-gray-200" />
                    <div className="p-4 space-y-2.5">
                      <div className="h-4 bg-gray-200 rounded w-3/4" />
                      <div className="h-3 bg-gray-200 rounded w-full" />
                      <div className="h-3 bg-gray-200 rounded w-2/3" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {isError && (
              <div className="bg-white rounded-xl border border-red-200 p-6 text-sm text-red-600">
                Unable to load clubs. Ensure the backend API is running on port 5000.
              </div>
            )}

            {!isLoading && !isError && clubsData?.data.length === 0 && (
              <div className="bg-white rounded-xl border border-gray-200 p-10 text-center">
                <p className="text-sm text-gray-600">No clubs match your current search or filters.</p>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-3 px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                >
                  Clear Filters
                </button>
              </div>
            )}

            {!isLoading && !isError && clubsData && clubsData.data.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {clubsData.data.map((club) => (
                  <Link
                    key={club.id}
                    to={`/clubs/${club.slug}`}
                    className="group bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-[0_0_28px_rgba(6,182,212,0.18)] hover:border-cyan-400/50 transition-all overflow-hidden flex flex-col"
                  >
                    <div className="h-40 bg-gray-100 flex items-center justify-center overflow-hidden border-b border-gray-100">
                      {club.logoUrl ? (
                        <img
                          src={club.logoUrl}
                          alt={`${club.name} Logo`}
                          className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center text-gray-400 px-4 text-center">
                          <Building2 className="h-8 w-8 mb-1.5 text-gray-300" />
                          <span className="text-xs font-medium text-gray-500 line-clamp-1">
                            {club.name} Logo
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="p-4 flex-1 flex flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold text-gray-900 text-sm group-hover:text-blue-600 line-clamp-2">
                          {club.name}
                        </h3>
                      </div>

                      <p className="mt-1.5 text-xs text-gray-600 line-clamp-2 flex-1">
                        {club.mission || club.description}
                      </p>

                      <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between text-xs">
                        <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 font-medium truncate max-w-[140px]">
                          {club.categoryName ?? 'General'}
                        </span>
                        <span className="inline-flex items-center gap-1 text-gray-500 font-medium">
                          <Users className="h-3.5 w-3.5" />
                          {club.memberCount}
                        </span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <ClubFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSaved={() => {
          void queryClient.invalidateQueries({ queryKey: ['clubs'] });
        }}
      />
    </div>
  );
}
