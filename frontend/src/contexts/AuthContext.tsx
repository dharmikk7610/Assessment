import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { appApi, bindApiAuth, type AppApi } from '../services/api';
import type { User } from '../types/api';
import { getTokenExpirationMs, isTokenExpired } from '../utils/jwt';

const STORAGE_KEY = 'etb_auth_session';

interface StoredSession {
  token: string;
  user: User;
}

export interface AuthContextValue {
  api: AppApi;
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  login(credentials: { email: string; password: string }): Promise<User>;
  register(payload: { name: string; email: string; password: string }): Promise<User>;
  logout(): void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function loadStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (!parsed.token || !parsed.user || isTokenExpired(parsed.token)) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return { token: parsed.token, user: parsed.user };
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

export interface AuthProviderProps {
  children: React.ReactNode;
  api?: AppApi;
}

export function AuthProvider({ children, api = appApi }: AuthProviderProps) {
  const [session, setSession] = useState<StoredSession | null>(() => loadStoredSession());
  const tokenRef = useRef<string | null>(session?.token ?? null);

  const logout = useCallback(() => {
    tokenRef.current = null;
    setSession(null);
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  useEffect(() => {
    tokenRef.current = session?.token ?? null;
    bindApiAuth(() => tokenRef.current, logout);
  }, [session?.token, logout]);

  useEffect(() => {
    if (!session?.token) return;
    const expMs = getTokenExpirationMs(session.token);
    const delayMs = expMs === null ? 0 : Math.max(0, expMs - Date.now());
    const timer = window.setTimeout(logout, delayMs);
    return () => window.clearTimeout(timer);
  }, [session?.token, logout]);

  const login = useCallback(
    async (credentials: { email: string; password: string }) => {
      const result = await api.auth.login(credentials);
      const next: StoredSession = { token: result.token, user: result.user };
      tokenRef.current = result.token;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setSession(next);
      return result.user;
    },
    [api],
  );

  const register = useCallback(
    async (payload: { name: string; email: string; password: string }) => {
      const result = await api.auth.register(payload);
      return result.user;
    },
    [api],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      api,
      user: session?.user ?? null,
      token: session?.token ?? null,
      isAuthenticated: Boolean(session?.token && session?.user),
      isAdmin: session?.user.role === 'ADMIN',
      login,
      register,
      logout,
    }),
    [api, session, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
