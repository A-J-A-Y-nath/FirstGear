import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {registerUnauthorizedHandler} from '../services/apiClient';
import {authService} from '../services/authService';
import type {AuthUser, LoginRequest, RegisterRequest, SetupAdminRequest} from '../types/auth';
import {authTokenStore} from '../utils/storage';

export interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  sessionNotice: string | null;
  login: (credentials: LoginRequest) => Promise<AuthUser>;
  register: (payload: RegisterRequest) => Promise<AuthUser>;
  setupInitialAdmin: (payload: SetupAdminRequest) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<AuthUser | null>;
  clearSessionNotice: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({children}: {children: ReactNode}) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const clearLocalAuth = useCallback((notice?: string) => {
    authTokenStore.clear();
    setUser(null);
    if (notice) {
      setSessionNotice(notice);
    }
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      clearLocalAuth('Your session expired or was revoked. Please sign in again.');
    });
    return () => {
      registerUnauthorizedHandler(null);
    };
  }, [clearLocalAuth]);

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    if (!authTokenStore.get()) {
      setUser(null);
      return null;
    }
    try {
      const profile = await authService.getCurrentUser();
      setUser(profile);
      return profile;
    } catch {
      clearLocalAuth('Your session could not be verified. Please sign in again.');
      return null;
    }
  }, [clearLocalAuth]);

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      if (authTokenStore.get()) {
        try {
          const profile = await authService.getCurrentUser();
          if (active) setUser(profile);
        } catch {
          if (active) clearLocalAuth();
        }
      }
      if (active) setIsInitializing(false);
    };
    void bootstrap();
    return () => {
      active = false;
    };
  }, [clearLocalAuth]);

  const login = useCallback(async (credentials: LoginRequest): Promise<AuthUser> => {
    setSessionNotice(null);
    const tokenData = await authService.login(credentials);
    authTokenStore.set(tokenData.access_token);
    // Explicitly retrieve authoritative current-user profile after login
    const profile = await authService.getCurrentUser();
    setUser(profile);
    return profile;
  }, []);

  const register = useCallback(async (payload: RegisterRequest): Promise<AuthUser> => {
    setSessionNotice(null);
    const tokenData = await authService.register(payload);
    authTokenStore.set(tokenData.access_token);
    const profile = await authService.getCurrentUser();
    setUser(profile);
    return profile;
  }, []);

  const setupInitialAdmin = useCallback(async (payload: SetupAdminRequest): Promise<AuthUser> => {
    setSessionNotice(null);
    return authService.setupInitialAdmin(payload);
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    try {
      if (authTokenStore.get()) {
        await authService.logout();
      }
    } catch {
      // Clear local session regardless of network failure during sign-out
    } finally {
      clearLocalAuth();
    }
  }, [clearLocalAuth]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isInitializing,
      sessionNotice,
      login,
      register,
      setupInitialAdmin,
      logout,
      refreshUser,
      clearSessionNotice: () => setSessionNotice(null),
    }),
    [user, isInitializing, sessionNotice, login, register, setupInitialAdmin, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
