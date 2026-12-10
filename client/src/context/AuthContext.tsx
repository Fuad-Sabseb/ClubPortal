import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  apiRequest,
  clearStoredTokens,
  getStoredTokens,
  setStoredTokens,
} from '../lib/apiClient';
import type {
  AuthTokensResponse,
  MeResponse,
  User,
  UserMembershipSummary,
} from '../types/auth';

export interface RegisterPayload {
  fullName: string;
  studentId: string;
  username: string;
  email: string;
  department: string;
  phone?: string;
  password: string;
}

interface AuthContextValue {
  user: User | null;
  memberships: UserMembershipSummary[];
  isLoading: boolean;
  isClubLeader: boolean;
  activeClubCount: number;
  login: (identifier: string, password: string) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [memberships, setMemberships] = useState<UserMembershipSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const refreshMe = useCallback(async () => {
    const { accessToken, refreshToken } = getStoredTokens();
    if (!accessToken && !refreshToken) {
      setUser(null);
      setMemberships([]);
      setIsLoading(false);
      return;
    }

    try {
      const data = await apiRequest<MeResponse>('/api/auth/me');
      setUser(data.user);
      setMemberships(data.memberships);
    } catch {
      clearStoredTokens();
      setUser(null);
      setMemberships([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  const login = useCallback(
    async (identifier: string, password: string) => {
      const data = await apiRequest<AuthTokensResponse>('/api/auth/login', {
        method: 'POST',
        body: { identifier, password },
        skipAuth: true,
      });
      setStoredTokens(data.accessToken, data.refreshToken);
      setUser(data.user);
      try {
        const me = await apiRequest<MeResponse>('/api/auth/me');
        setMemberships(me.memberships);
      } catch {
        setMemberships([]);
      }
      return data.user;
    },
    []
  );

  const register = useCallback(async (payload: RegisterPayload) => {
    const data = await apiRequest<AuthTokensResponse>('/api/auth/register', {
      method: 'POST',
      body: payload,
      skipAuth: true,
    });
    setStoredTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    setMemberships([]);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    const { refreshToken } = getStoredTokens();
    try {
      if (refreshToken) {
        await apiRequest<{ message: string }>('/api/auth/logout', {
          method: 'POST',
          body: { refreshToken },
        });
      }
    } catch {
      // Clear local session regardless of server response
    } finally {
      clearStoredTokens();
      setUser(null);
      setMemberships([]);
    }
  }, []);

  const isClubLeader = useMemo(
    () =>
      memberships.some(
        (m) => m.status === 'active' && m.clubRole !== 'member'
      ),
    [memberships]
  );

  const activeClubCount = useMemo(
    () => memberships.filter((m) => m.status === 'active').length,
    [memberships]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      memberships,
      isLoading,
      isClubLeader,
      activeClubCount,
      login,
      register,
      logout,
      refreshMe,
    }),
    [user, memberships, isLoading, isClubLeader, activeClubCount, login, register, logout, refreshMe]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
