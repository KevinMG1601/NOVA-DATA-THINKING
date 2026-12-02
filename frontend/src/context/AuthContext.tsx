import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { User } from 'firebase/auth';
import { ACTIVE_BRANCH_KEY } from '@/config/constants';
import { configureApiClient } from '@/services/apiClient';
import {
  ensureFirebase,
  fetchConfig,
  fetchMe,
  getIdToken,
  isDemoMode,
  loginDemo,
  loginWithEmail,
  logout as logoutService,
  subscribeFirebaseUser,
} from '@/services/authService';
import { clearDemoToken, getDemoToken } from '@/services/demoSession';
import type { AppConfig, Branch, MeResponse, Role, UserProfile } from '@/types';
import { queryClient } from '@/app/queryClient';
import { setEvidenceCacheUser } from '@/pwa/evidenceCache';
import { restoreQueryCache } from '@/pwa/queryPersist';
import { clearOfflineSession } from '@/pwa/sessionCleanup';
import { authArrival, completeLoginProfile, prepareLoginActivity } from '@/services/loginSession';
import { clearActivity, sessionIdleExpired, touchActivity } from '@/services/sessionActivity';
import { disablePush } from '@/services/pushService';

interface AuthContextValue {
  loading: boolean;
  config: AppConfig | null;
  firebaseUser: User | null;
  profile: UserProfile | null;
  role: Role | null;
  branches: Branch[];
  activeBranchId: string;
  setActiveBranchId: (id: string) => void;
  sessionActive: boolean;
  login: (email: string, password: string) => Promise<void>;
  loginWithDemo: (userId: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [me, setMe] = useState<MeResponse | null>(null);
  const [activeBranchId, setActiveBranchIdState] = useState('');

  const sessionRevision = useRef(0);

  const clearSession = useCallback(() => {
    sessionRevision.current += 1;
    setActiveBranchIdState('');
    setMe(null);
    setFirebaseUser(null);
  }, []);

  const wipeOfflineSession = useCallback(() => {
    queryClient.clear();
    setEvidenceCacheUser('');
    void clearOfflineSession();
  }, []);

  useEffect(() => {
    configureApiClient({
      getToken: () => getIdToken(false),
      forceRefreshToken: () => getIdToken(true),
      onUnauthorized: () => {
        void logoutService().finally(() => {
          clearActivity();
          clearSession();
          wipeOfflineSession();
        });
      },
    });
  }, [clearSession, wipeOfflineSession]);

  const loadProfile = useCallback(async () => {
    const revision = sessionRevision.current;
    const profile = await fetchMe();
    if (revision !== sessionRevision.current) return;
    setEvidenceCacheUser(profile.user.id);
    await restoreQueryCache(profile.user.id);
    if (revision !== sessionRevision.current) return;
    setMe(profile);
    const stored = localStorage.getItem(ACTIVE_BRANCH_KEY) ?? sessionStorage.getItem(ACTIVE_BRANCH_KEY);
    const next = profile.branches.length === 1
      ? (profile.branches[0]?.id ?? '')
      : stored && profile.branches.some((branch) => branch.id === stored)
        ? stored
        : '';
    setActiveBranchIdState(next);
    localStorage.setItem(ACTIVE_BRANCH_KEY, next);
  }, []);

  useEffect(() => {
    let active = true;
    let unsubscribe: () => void = () => undefined;
    void (async () => {
      try {
        const loaded = await fetchConfig();
        if (!active) return;
        setConfig(loaded);
        await ensureFirebase(loaded);
        if (!active) return;
        if (loaded.demo) {
          const token = getDemoToken();
          if (token) {
            try {
              await loadProfile();
            } catch {
              clearDemoToken();
            }
          }
          if (active) setLoading(false);
        } else {
          unsubscribe = subscribeFirebaseUser((user) => {
            if (!active) return;
            const arrival = authArrival(user, sessionIdleExpired());
            if (arrival === 'signed-out') {
              clearSession();
              wipeOfflineSession();
              setLoading(false);
              return;
            }
            if (arrival === 'idle-logout') {
              void logoutService().finally(() => {
                clearActivity();
                setMe(null);
                wipeOfflineSession();
                if (active) setLoading(false);
              });
              return;
            }
            setFirebaseUser(user);
            touchActivity();
            void loadProfile()
              .catch(() => setMe(null))
              .finally(() => {
                if (active) setLoading(false);
              });
          });
        }
      } catch {
        if (active) {
          setConfig(null);
          setLoading(false);
        }
      }
    })();
    return () => {
      active = false;
      unsubscribe();
    };
  }, [loadProfile, clearSession, wipeOfflineSession]);

  const setActiveBranchId = useCallback((id: string) => {
    setActiveBranchIdState(id);
    localStorage.setItem(ACTIVE_BRANCH_KEY, id);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    prepareLoginActivity(clearActivity, () => touchActivity(true));
    await loginWithEmail(email, password);
    await completeLoginProfile(loadProfile, logoutService);
  }, [loadProfile]);

  const loginWithDemo = useCallback(async (userId: string) => {
    clearSession();
    wipeOfflineSession();
    await loginDemo(userId);
    await loadProfile();
  }, [loadProfile, clearSession, wipeOfflineSession]);

  const logout = useCallback(async () => {
    await disablePush();
    clearSession();
    wipeOfflineSession();
    clearActivity();
    await logoutService();
  }, [clearSession, wipeOfflineSession]);

  useEffect(() => {
    if (!me?.user) return;
    const mark = () => {
      if (sessionIdleExpired()) {
        void logout();
        return;
      }
      touchActivity();
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') mark();
    };
    window.addEventListener('pointerdown', mark);
    window.addEventListener('keydown', mark);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', mark);
    return () => {
      window.removeEventListener('pointerdown', mark);
      window.removeEventListener('keydown', mark);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', mark);
    };
  }, [me?.user, logout]);

  const value = useMemo<AuthContextValue>(() => ({
    loading,
    config,
    firebaseUser,
    profile: me?.user ?? null,
    role: me?.role ?? me?.user.role ?? null,
    branches: me?.branches ?? [],
    activeBranchId,
    setActiveBranchId,
    sessionActive: Boolean(me?.session.active && me.user),
    login,
    loginWithDemo,
    logout,
    refreshProfile: loadProfile,
  }), [loading, config, firebaseUser, me, activeBranchId, setActiveBranchId, login, loginWithDemo, logout, loadProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth debe usarse dentro de AuthProvider.');
  return value;
}

export { isDemoMode };
