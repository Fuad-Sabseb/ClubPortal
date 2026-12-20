import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Calendar,
  CheckCheck,
  CheckSquare,
  ChevronDown,
  Compass,
  FileSearch,
  HelpCircle,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  User as UserIcon,
  Users,
  Vote,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { apiRequest } from '../../lib/apiClient';
import type { NotificationsResponse } from '../../types/communication';
import { HelpModal } from './HelpModal';

interface AppLayoutProps {
  children: ReactNode;
}

const ROLE_LABELS: Record<string, string> = {
  student: 'Student',
  faculty_advisor: 'Faculty Advisor',
  student_union_admin: 'Student Union Admin',
};

export function AppLayout({ children }: AppLayoutProps) {
  const { user, isClubLeader, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const searchInputRef = useRef<HTMLInputElement>(null);

  const { data: notifData } = useQuery<NotificationsResponse>({
    queryKey: ['notifications'],
    queryFn: () => apiRequest<NotificationsResponse>('/api/notifications'),
    enabled: Boolean(user),
    refetchInterval: 30_000,
  });

  const handleMarkRead = async (id: string, linkUrl: string | null) => {
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
    } catch {
      // ignore
    }
    if (linkUrl) {
      setNotificationsOpen(false);
      navigate(linkUrl);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' });
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
      showToast('All notifications marked as read', 'info');
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        if (user) {
          setNotificationsOpen((prev) => !prev);
          setProfileOpen(false);
        }
      } else if (e.key === 'Escape') {
        setProfileOpen(false);
        setNotificationsOpen(false);
        setHelpOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [user]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/?search=${encodeURIComponent(q)}` : '/');
  };

  const handleLogout = async () => {
    setProfileOpen(false);
    await logout();
    showToast('Signed out successfully', 'info');
    navigate('/login');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
      isActive
        ? 'bg-blue-50 text-blue-700'
        : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900'
    }`;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Persistent Top Navigation Header */}
      <header className="sticky top-0 z-30 h-16 bg-slate-950/80 backdrop-blur-xl border-b border-cyan-500/20 px-4 lg:px-6 flex items-center justify-between gap-4 shadow-[0_4px_24px_rgba(0,0,0,0.4)]">
        <div className="flex items-center gap-3 shrink-0">
          {user && (
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              className="p-2 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-white/5"
              aria-label="Toggle navigation sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>
          )}
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-cyan-500 to-indigo-600 text-white flex items-center justify-center font-bold text-xs tracking-tight shadow-[0_0_16px_rgba(6,182,212,0.45)] group-hover:scale-105 transition-transform">
              JU
            </div>
            <span className="font-semibold text-white text-base tracking-tight">
              JUSU <span className="text-cyan-400">Portal</span>
            </span>
          </Link>
        </div>

        {/* Global Search Bar */}
        <form onSubmit={handleSearchSubmit} className="flex-1 max-w-xl hidden sm:block">
          <div className="relative">
            <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search clubs, events, or resources..."
              className="w-full pl-9 pr-4 py-2 text-sm bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        </form>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {user ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen((prev) => !prev);
                  setProfileOpen(false);
                }}
                className="relative p-2 rounded-lg text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                aria-label="Notifications (Alt+N)"
                title="Notifications (Alt+N)"
              >
                <Bell className="h-5 w-5" />
                {(notifData?.unreadCount ?? 0) > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {notifData!.unreadCount > 9 ? '9+' : notifData!.unreadCount}
                  </span>
                )}
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen((prev) => !prev);
                    setNotificationsOpen(false);
                  }}
                  className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-gray-100 text-gray-700"
                  aria-expanded={profileOpen}
                  aria-label="User menu"
                >
                  <div className="h-8 w-8 rounded-full bg-gray-800 text-white flex items-center justify-center">
                    <UserIcon className="h-4 w-4" />
                  </div>
                  <span className="hidden md:inline text-sm font-medium max-w-[140px] truncate">
                    {user.fullName}
                  </span>
                  <ChevronDown className="h-4 w-4 text-gray-500" />
                </button>

                {profileOpen && (
                  <div className="absolute right-0 mt-2 w-64 bg-white rounded-xl border border-gray-200 shadow-lg py-2 z-40">
                    <div className="px-4 py-2 border-b border-gray-100">
                      <p className="text-sm font-semibold text-gray-900 truncate">
                        {user.fullName}
                      </p>
                      <p className="text-xs text-gray-500 truncate">{user.email}</p>
                      <span className="inline-block mt-1.5 px-2 py-0.5 text-[11px] font-medium rounded-full bg-blue-50 text-blue-700">
                        {ROLE_LABELS[user.role] ?? user.role}
                      </span>
                    </div>
                    <Link
                      to="/settings"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                    >
                      <Settings className="h-4 w-4 text-gray-500" />
                      Account &amp; Password
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50"
                    >
                      <LogOut className="h-4 w-4" />
                      Sign Out
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="px-3.5 py-2 text-sm font-medium rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="px-3.5 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
              >
                Register
              </Link>
            </div>
          )}
        </div>
      </header>

      <div className="flex flex-1">
        {/* Collapsible Left Sidebar for Authenticated Users */}
        {user && sidebarOpen && (
          <aside className="w-60 shrink-0 bg-white border-r border-gray-200 p-4 hidden md:flex flex-col gap-1">
            <div className="text-xs font-semibold uppercase tracking-wider text-gray-400 px-3 mb-1">
              Navigation
            </div>
            <NavLink to="/" end className={navLinkClass}>
              <Compass className="h-4 w-4" />
              Discover Clubs
            </NavLink>
            <NavLink to="/dashboard" className={navLinkClass}>
              <CheckSquare className="h-4 w-4" />
              Dashboard
            </NavLink>
            <NavLink to="/my-clubs" className={navLinkClass}>
              <Users className="h-4 w-4" />
              My Clubs
            </NavLink>
            <NavLink to="/events" className={navLinkClass}>
              <Calendar className="h-4 w-4" />
              Event Calendar
            </NavLink>

            {(isClubLeader || user.role === 'student_union_admin') && (
              <>
                <div className="text-xs font-semibold uppercase tracking-wider text-gray-400 px-3 mt-4 mb-1">
                  Club Operations
                </div>
                <NavLink to="/finance" className={navLinkClass}>
                  <Wallet className="h-4 w-4" />
                  Budget Tracker
                </NavLink>
                <NavLink to="/elections" className={navLinkClass}>
                  <Vote className="h-4 w-4" />
                  Elections
                </NavLink>
              </>
            )}

            {(user.role === 'faculty_advisor' || user.role === 'student_union_admin') && (
              <>
                <div className="text-xs font-semibold uppercase tracking-wider text-gray-400 px-3 mt-4 mb-1">
                  Governance
                </div>
                <NavLink to="/approvals" className={navLinkClass}>
                  <ShieldCheck className="h-4 w-4" />
                  Approvals Queue
                </NavLink>
                <NavLink to="/reports" className={navLinkClass}>
                  <BarChart3 className="h-4 w-4" />
                  Analytical Reports
                </NavLink>
                {user.role === 'student_union_admin' && (
                  <NavLink to="/audit-logs" className={navLinkClass}>
                    <FileSearch className="h-4 w-4" />
                    Audit Logs
                  </NavLink>
                )}
              </>
            )}
          </aside>
        )}

        <main className="flex-1 min-w-0">{children}</main>
      </div>

      {/* Notification Drawer (Alt+N) */}
      {notificationsOpen && (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/20" onClick={() => setNotificationsOpen(false)}>
          <div
            className="w-full max-w-sm bg-white h-full border-l border-gray-200 shadow-xl p-5 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <h2 className="font-semibold text-gray-900 flex items-center gap-2">
                <Bell className="h-4 w-4 text-blue-600" />
                Notifications
                {(notifData?.unreadCount ?? 0) > 0 && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">
                    {notifData!.unreadCount} new
                  </span>
                )}
              </h2>
              <div className="flex items-center gap-1">
                {(notifData?.unreadCount ?? 0) > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 rounded"
                    title="Mark all as read"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Read all
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setNotificationsOpen(false)}
                  className="p-1 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100"
                  aria-label="Close notifications"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-gray-100 mt-2">
              {!notifData || notifData.notifications.length === 0 ? (
                <div className="h-full flex items-center justify-center text-center text-sm text-gray-500 px-4">
                  You&apos;re all caught up! New club updates, approvals, and task assignments appear here.
                </div>
              ) : (
                notifData.notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => handleMarkRead(n.id, n.linkUrl)}
                    className={`w-full text-left py-3 px-2 rounded-lg transition-colors hover:bg-gray-50 ${
                      !n.isRead ? 'bg-blue-50/50' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-medium text-gray-900">{n.title}</span>
                      {!n.isRead && (
                        <span className="h-2 w-2 rounded-full bg-blue-600 shrink-0 mt-1.5" />
                      )}
                    </div>
                    <p className="text-xs text-gray-600 mt-0.5 line-clamp-2">{n.message}</p>
                    <span className="text-[11px] text-gray-400 mt-1 block">
                      {new Date(n.createdAt).toLocaleString()}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Universal Floating Help Button (PDF Figure 6 & §3.5.2.1) */}
      <button
        type="button"
        onClick={() => setHelpOpen(true)}
        className="fixed bottom-6 right-6 z-30 h-12 w-12 rounded-full bg-gradient-to-br from-cyan-500 to-indigo-600 text-white shadow-[0_0_24px_rgba(6,182,212,0.45)] hover:brightness-110 flex items-center justify-center transition-transform hover:scale-105"
        aria-label="Open Help and FAQs"
        title="Help & Keyboard Shortcuts"
      >
        <HelpCircle className="h-6 w-6" />
      </button>

      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}
