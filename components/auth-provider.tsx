'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, googleAuthProvider, testFirestoreConnection } from '@/lib/firebase';
import { ADMIN_BOOTSTRAP_EMAIL } from '@/lib/plans';
import { OperationType, handleFirestoreError } from '@/lib/firestore-errors';
import type { UserProfile } from '@/lib/types';

interface AuthContextValue {
  user: User | null;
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

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const syncUserProfile = useCallback(async (firebaseUser: User): Promise<UserProfile | null> => {
    const userPath = `users/${firebaseUser.uid}`;
    const userRef = doc(db, 'users', firebaseUser.uid);
    const isBootstrapAdmin =
      firebaseUser.email === ADMIN_BOOTSTRAP_EMAIL && firebaseUser.emailVerified;

    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const existing = snap.data() as UserProfile;
        if (existing.emailVerified !== firebaseUser.emailVerified) {
          await updateDoc(userRef, {
            emailVerified: firebaseUser.emailVerified,
            updatedAt: serverTimestamp(),
          });
          return { ...existing, emailVerified: firebaseUser.emailVerified };
        }
        return existing;
      }

      const initialProfile: UserProfile = {
        uid: firebaseUser.uid,
        email: firebaseUser.email || 'user@example.com',
        displayName:
          firebaseUser.displayName?.trim() ||
          firebaseUser.email?.split('@')[0] ||
          'Creator',
        role: isBootstrapAdmin ? 'admin' : 'user',
        status: 'active',
        planId: 'free',
        creditsRemaining: 50,
        creditsTotal: 50,
        emailVerified: firebaseUser.emailVerified,
      };

      await setDoc(userRef, {
        ...initialProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const subRef = doc(db, 'subscriptions', firebaseUser.uid);
      const subSnap = await getDoc(subRef);
      if (!subSnap.exists()) {
        await setDoc(subRef, {
          ownerId: firebaseUser.uid,
          planId: 'free',
          billingCycle: 'monthly',
          status: 'active',
          updatedAt: serverTimestamp(),
        });
      }

      return initialProfile;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }
  }, []);

  useEffect(() => {
    void testFirestoreConnection();
    let settled = false;
    const fallbackTimer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        setAuthReady(true);
      }
    }, 3000);

    let unsubscribe = () => {};
    try {
      unsubscribe = onAuthStateChanged(
        auth,
        async (nextUser) => {
          setUser(nextUser);
          if (nextUser) {
            try {
              const loaded = await syncUserProfile(nextUser);
              setProfile(loaded);
            } catch (err) {
              console.error('Failed to sync profile:', err);
              setProfile(null);
            }
          } else {
            setProfile(null);
          }
          settled = true;
          window.clearTimeout(fallbackTimer);
          setAuthReady(true);
        },
        (err) => {
          console.error('Firebase auth observer error:', err);
          settled = true;
          window.clearTimeout(fallbackTimer);
          setAuthReady(true);
        }
      );
    } catch (err) {
      console.error('Firebase auth initialization failed:', err);
      settled = true;
      window.clearTimeout(fallbackTimer);
      Promise.resolve().then(() => setAuthReady(true));
    }

    return () => {
      window.clearTimeout(fallbackTimer);
      unsubscribe();
    };
  }, [syncUserProfile]);

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleAuthProvider);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email, password);
  }, []);

  const registerWithEmail = useCallback(
    async (email: string, password: string, displayName: string) => {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (displayName.trim()) {
        await updateProfile(cred.user, { displayName: displayName.trim() });
      }
      await sendEmailVerification(cred.user);
    },
    []
  );

  const resendVerification = useCallback(async () => {
    if (!auth.currentUser) throw new Error('No active user session.');
    await sendEmailVerification(auth.currentUser);
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email);
  }, []);

  const updateDisplayName = useCallback(
    async (displayName: string) => {
      if (!auth.currentUser) throw new Error('Sign in required.');
      const trimmed = displayName.trim();
      if (!trimmed || trimmed.length > 100) {
        throw new Error('Display name must be between 1 and 100 characters.');
      }
      await updateProfile(auth.currentUser, { displayName: trimmed });
      const userRef = doc(db, 'users', auth.currentUser.uid);
      try {
        await updateDoc(userRef, {
          displayName: trimmed,
          updatedAt: serverTimestamp(),
        });
        setProfile((prev) => (prev ? { ...prev, displayName: trimmed } : prev));
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${auth.currentUser.uid}`);
      }
    },
    []
  );

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    const updatedUser = auth.currentUser;
    setUser(updatedUser);
    const loaded = await syncUserProfile(updatedUser);
    setProfile(loaded);
  }, [syncUserProfile]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
  }, []);

  const authFetch = useCallback(async (input: RequestInfo | URL, init?: RequestInit) => {
    const current = auth.currentUser;
    if (!current) {
      throw new Error('Authentication required.');
    }
    const token = await current.getIdToken();
    const headers = new Headers(init?.headers);
    headers.set('Authorization', `Bearer ${token}`);
    return fetch(input, { ...init, headers });
  }, []);

  const isAdmin = Boolean(
    user &&
      user.emailVerified &&
      (profile?.role === 'admin' || user.email === ADMIN_BOOTSTRAP_EMAIL)
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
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
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
