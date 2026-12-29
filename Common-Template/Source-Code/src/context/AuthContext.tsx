import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { api } from '../services/api';
import { getPendingSyncCount, initOfflineDb, syncPendingQueue } from '../services/offlineDb';
import { AuthSession, UserProfile, Workshop } from '../types/models';

const SESSION_KEY = 'wc_auth_session';

interface AuthContextValue {
  session: AuthSession | null;
  user: UserProfile | null;
  workshop: Workshop | null;
  token: string | null;
  isLoading: boolean;
  isOnline: boolean;
  pendingSyncCount: number;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    email: string;
    password: string;
    full_name: string;
    workshop_name: string;
    role: 'owner' | 'technician';
  }) => Promise<void>;
  logout: () => Promise<void>;
  syncNow: () => Promise<void>;
  refreshPendingCount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);

  const refreshPendingCount = async () => {
    const cnt = await getPendingSyncCount().catch(() => 0);
    setPendingSyncCount(cnt);
  };

  const syncNow = async () => {
    if (!session?.access_token) return;
    await syncPendingQueue(session.access_token);
    await refreshPendingCount();
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      await initOfflineDb().catch(() => undefined);
      const raw = await AsyncStorage.getItem(SESSION_KEY);
      if (raw && mounted) {
        setSession(JSON.parse(raw) as AuthSession);
      }
      await refreshPendingCount();
      if (mounted) setIsLoading(false);
    })();

    const unsub = NetInfo.addEventListener((state) => {
      const online = Boolean(state.isConnected && state.isInternetReachable !== false);
      setIsOnline(online);
      if (online && session?.access_token) {
        syncPendingQueue(session.access_token)
          .then(() => refreshPendingCount())
          .catch(() => undefined);
      }
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, [session?.access_token]);

  const persistSession = async (next: AuthSession | null) => {
    setSession(next);
    if (next) {
      await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(next));
    } else {
      await AsyncStorage.removeItem(SESSION_KEY);
    }
  };

  const login = async (email: string, password: string) => {
    const next = await api.login(email, password);
    await persistSession(next);
  };

  const register = async (payload: {
    email: string;
    password: string;
    full_name: string;
    workshop_name: string;
    role: 'owner' | 'technician';
  }) => {
    const next = await api.register(payload);
    await persistSession(next);
  };

  const logout = async () => {
    if (session?.access_token) {
      await api.logout(session.access_token).catch(() => undefined);
    }
    await persistSession(null);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        workshop: session?.workshop ?? null,
        token: session?.access_token ?? null,
        isLoading,
        isOnline,
        pendingSyncCount,
        login,
        register,
        logout,
        syncNow,
        refreshPendingCount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
