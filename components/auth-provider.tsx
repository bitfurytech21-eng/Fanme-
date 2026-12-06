'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authClient } from '@/lib/auth-client';
import { ADMIN_BOOTSTRAP_EMAIL } from '@/lib/plans';
import type { UserProfile } from '@/lib/types';

export interface FanmeUser {
  uid: string;
  id: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  image?: string | null;
  providerData?: Array<{ providerId: string }>;
}

interface AuthContextValue {
  user: FanmeUser | null;
  profile: UserProfile | null;
  authReady: boolean;
  isAdmin: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string, displayName: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  updateDisplayName: (displayName: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

type SessionUser = {
  id: string;
  email: string;
  emailVerified: boolean;
  name: string;
  image?: string | null;
  role?: string;
  status?: string;
  planId?: string;
  creditsRemaining?: number;
  creditsTotal?: number;
};

function mapUser(value: SessionUser | null | undefined): FanmeUser | null {
  if (!value) return null;
  return {
    uid: value.id,
    id: value.id,
    email: value.email,
    emailVerified: Boolean(value.emailVerified),
    displayName: value.name || value.email.split('@')[0] || 'Creator',
    image: value.image,
    providerData: [],
  };
}

function mapProfile(value: SessionUser | null | undefined): UserProfile | null {
  if (!value) return null;
  return {
    uid: value.id,
    email: value.email,
    displayName: value.name || value.email.split('@')[0] || 'Creator',
    role: value.role === 'admin' ? 'admin' : 'user',
    status: value.status === 'suspended' ? 'suspended' : 'active',
    planId: (value.planId || 'free') as UserProfile['planId'],
    creditsRemaining: Number(value.creditsRemaining ?? 50),
    creditsTotal: Number(value.creditsTotal ?? 50),
    emailVerified: Boolean(value.emailVerified),
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { data: session, isPending } = authClient.useSession();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const sessionUser = session?.user as SessionUser | undefined;
  const user = useMemo(() => mapUser(sessionUser), [sessionUser]);

  useEffect(() => {
    setProfile(mapProfile(sessionUser));
  }, [sessionUser]);

  const signInWithGoogle = useCallback(async () => {
    const result = await authClient.signIn.social({
      provider: 'google',
      callbackURL: '/dashboard',
    });
    if (result.error) throw new Error(result.error.message || 'Google sign-in failed.');
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const result = await authClient.signIn.email({ email, password, callbackURL: '/dashboard' });
    if (result.error) throw new Error(result.error.message || 'Sign-in failed.');
  }, []);

  const registerWithEmail = useCallback(async (email: string, password: string, displayName: string) => {
    const result = await authClient.signUp.email({
      email,
      password,
      name: displayName,
      callbackURL: '/dashboard',
    });
    if (result.error) throw new Error(result.error.message || 'Registration failed.');
  }, []);

  const resendVerification = useCallback(async () => {
    if (!user?.email) throw new Error('Sign in or register before requesting verification.');
    const result = await authClient.sendVerificationEmail({
      email: user.email,
      callbackURL: '/dashboard',
    });
    if (result.error) throw new Error(result.error.message || 'Unable to send verification email.');
  }, [user]);

  const sendPasswordReset = useCallback(async (email: string) => {
    const result = await authClient.requestPasswordReset({
      email,
      redirectTo: '/reset-password',
    });
    if (result.error) throw new Error(result.error.message || 'Unable to request password reset.');
  }, []);

  const updateDisplayName = useCallback(async (displayName: string) => {
    const trimmed = displayName.trim();
    if (!trimmed || trimmed.length > 100) {
      throw new Error('Display name must be between 1 and 100 characters.');
    }
    const result = await authClient.updateUser({ name: trimmed });
    if (result.error) throw new Error(result.error.message || 'Unable to update display name.');
    setProfile((previous) => previous ? { ...previous, displayName: trimmed } : previous);
  }, []);

  const refreshProfile = useCallback(async () => {
    await authClient.getSession();
  }, []);

  const logout = useCallback(async () => {
    const result = await authClient.signOut();
    if (result.error) throw new Error(result.error.message || 'Unable to sign out.');
    setProfile(null);
  }, []);

  const authFetch = useCallback(async (input: RequestInfo | URL, init?: RequestInit) => {
    return fetch(input, { ...init, credentials: 'include' });
  }, []);

  const isAdmin = Boolean(
    user &&
    user.emailVerified &&
    (profile?.role === 'admin' || user.email.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase())
  );

  const value = useMemo<AuthContextValue>(() => ({
    user,
    profile,
    authReady: !isPending,
    isAdmin,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resendVerification,
    sendPasswordReset,
    updateDisplayName,
    logout,
    refreshProfile,
    authFetch,
  }), [user, profile, isPending, isAdmin, signInWithGoogle, signInWithEmail, registerWithEmail, resendVerification, sendPasswordReset, updateDisplayName, logout, refreshProfile, authFetch]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
