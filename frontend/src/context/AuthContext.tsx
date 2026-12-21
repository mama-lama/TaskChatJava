import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { api, ApiError, setUnauthorizedHandler, type RegisterPayload } from '../lib/api';
import { updateUserInChatDetails, updateUserInChats } from '../lib/chatCache';
import type { ChatDetails, ChatSummary, Me } from '../types/api';
import { useToast } from './ToastContext';

export type AuthStatus = 'loading' | 'authenticated' | 'guest';

interface AuthContextValue {
  user: Me | null;
  status: AuthStatus;
  sessionExpired: boolean;
  clearSessionExpired: () => void;
  login: (username: string, password: string) => Promise<Me>;
  register: (payload: RegisterPayload) => Promise<Me>;
  logout: () => Promise<void>;
  updateProfile: (displayName: string) => Promise<Me>;
  applyUser: (user: Me) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [sessionExpired, setSessionExpired] = useState(false);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  const userRef = useRef<Me | null>(null);
  const locationRef = useRef(location);
  const toastRef = useRef(toast);
  userRef.current = user;
  locationRef.current = location;
  toastRef.current = toast;

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    api.auth
      .me(controller.signal)
      .then((me) => {
        if (cancelled) {
          return;
        }
        setUser(me);
        setStatus('authenticated');
      })
      .catch((error) => {
        if (cancelled) {
          return;
        }
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
        setUser(null);
        setStatus('guest');
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (!userRef.current) {
        return;
      }
      const currentLocation = locationRef.current;
      const currentPath = `${currentLocation.pathname}${currentLocation.search}`;
      const isAuthPage =
        currentLocation.pathname.startsWith('/login') || currentLocation.pathname.startsWith('/register');

      userRef.current = null;
      setUser(null);
      setStatus('guest');
      setSessionExpired(true);
      queryClient.clear();

      if (!isAuthPage) {
        navigate(`/login?next=${encodeURIComponent(currentPath)}&expired=1`, { replace: true });
      }
    });
    return () => setUnauthorizedHandler(null);
  }, [navigate, queryClient]);

  const login = useCallback(async (username: string, password: string) => {
    const me = await api.auth.login(username, password);
    setSessionExpired(false);
    setUser(me);
    setStatus('authenticated');
    return me;
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    return api.auth.register(payload);
  }, []);

  const clearSessionExpired = useCallback(() => setSessionExpired(false), []);

  const logout = useCallback(async () => {
    try {
      await api.auth.logout();
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) {
        // Even if the server call failed, clear the local session below.
      }
    } finally {
      setUser(null);
      setStatus('guest');
      setSessionExpired(false);
      queryClient.clear();
      toastRef.current.toast('Вы вышли из аккаунта', 'info');
      navigate('/login', { replace: true });
    }
  }, [navigate, queryClient]);

  const updateProfile = useCallback(
    async (displayName: string) => {
      const updated = await api.users.updateProfile(displayName);
      setUser(updated);
      const publicUser = { id: updated.id, username: updated.username, displayName: updated.displayName };
      queryClient.setQueryData<ChatSummary[]>(['chats'], (prev) => updateUserInChats(prev, publicUser));
      queryClient.setQueriesData<ChatDetails>({ queryKey: ['chat'] }, (prev) =>
        updateUserInChatDetails(prev, publicUser),
      );
      return updated;
    },
    [queryClient],
  );

  const applyUser = useCallback((next: Me) => {
    setUser((current) => (current && current.id === next.id ? { ...current, ...next } : current));
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      sessionExpired,
      clearSessionExpired,
      login,
      register,
      logout,
      updateProfile,
      applyUser,
    }),
    [user, status, sessionExpired, clearSessionExpired, login, register, logout, updateProfile, applyUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
