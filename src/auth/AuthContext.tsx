import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from '../api';
import type {
  BootstrapData,
  EligibilityInfo,
  LearnerProfile,
  PendingIntent,
  SafeUser,
} from '../types';

interface AuthContextValue {
  bootstrap: BootstrapData | null;
  loadingBootstrap: boolean;
  user: SafeUser | null;
  learnerProfile: LearnerProfile | null;
  eligibility: EligibilityInfo | null;
  unreadNotifications: number;
  pendingIntent: PendingIntent | null;
  setPendingIntent: (intent: PendingIntent | null) => void;
  refreshBootstrap: () => Promise<void>;
  refreshMe: () => Promise<void>;
  login: (email: string, password: string) => Promise<SafeUser>;
  setupOwner: (payload: {
    fullName: string;
    email: string;
    phone?: string;
    password: string;
  }) => Promise<SafeUser>;
  registerLearner: (payload: Record<string, unknown>) => Promise<SafeUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [bootstrap, setBootstrap] = useState<BootstrapData | null>(null);
  const [loadingBootstrap, setLoadingBootstrap] = useState(true);
  const [user, setUser] = useState<SafeUser | null>(null);
  const [learnerProfile, setLearnerProfile] = useState<LearnerProfile | null>(null);
  const [eligibility, setEligibility] = useState<EligibilityInfo | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [pendingIntent, setPendingIntent] = useState<PendingIntent | null>(null);

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await apiRequest<BootstrapData>('/public/bootstrap');
      setBootstrap(data);
    } catch {
      // keep previous bootstrap if transient error
    } finally {
      setLoadingBootstrap(false);
    }
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const data = await apiRequest<{
        user: SafeUser;
        learnerProfile: LearnerProfile | null;
        eligibility: EligibilityInfo | null;
        unreadNotifications: number;
      }>('/auth/me');
      setUser(data.user);
      setLearnerProfile(data.learnerProfile);
      setEligibility(data.eligibility);
      setUnreadNotifications(data.unreadNotifications);
    } catch {
      // session expired
      setAuthToken(null);
      setUser(null);
      setLearnerProfile(null);
      setEligibility(null);
      setUnreadNotifications(0);
    }
  }, []);

  useEffect(() => {
    void refreshBootstrap();
  }, [refreshBootstrap]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiRequest<{
      token: string;
      user: SafeUser;
      learnerProfile: LearnerProfile | null;
    }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setAuthToken(res.token);
    setUser(res.user);
    setLearnerProfile(res.learnerProfile);
    await refreshMe();
    return res.user;
  }, [refreshMe]);

  const setupOwner = useCallback(
    async (payload: { fullName: string; email: string; phone?: string; password: string }) => {
      const res = await apiRequest<{ token: string; user: SafeUser }>('/auth/setup-owner', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAuthToken(res.token);
      setUser(res.user);
      setLearnerProfile(null);
      await refreshBootstrap();
      return res.user;
    },
    [refreshBootstrap]
  );

  const registerLearner = useCallback(
    async (payload: Record<string, unknown>) => {
      const res = await apiRequest<{
        token: string;
        user: SafeUser;
        learnerProfile: LearnerProfile;
        eligibility: EligibilityInfo;
      }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAuthToken(res.token);
      setUser(res.user);
      setLearnerProfile(res.learnerProfile);
      setEligibility(res.eligibility);
      return res.user;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore if token already invalid
    }
    setAuthToken(null);
    setUser(null);
    setLearnerProfile(null);
    setEligibility(null);
    setUnreadNotifications(0);
    setPendingIntent(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        bootstrap,
        loadingBootstrap,
        user,
        learnerProfile,
        eligibility,
        unreadNotifications,
        pendingIntent,
        setPendingIntent,
        refreshBootstrap,
        refreshMe,
        login,
        setupOwner,
        registerLearner,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
