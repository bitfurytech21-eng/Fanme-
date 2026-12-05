'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { PublicShell } from '@/components/public-shell';
import { KeyRound, LogIn } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const { user, authReady, signInWithGoogle, signInWithEmail, sendPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetMode, setResetMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (authReady && user) {
      router.replace('/dashboard');
    }
  }, [authReady, user, router]);

  async function handleGoogleLogin() {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      if (resetMode) {
        await sendPasswordReset(email.trim());
        setNotice('Password reset instructions sent if an account exists for that email.');
        setResetMode(false);
      } else {
        await signInWithEmail(email.trim(), password);
        router.push('/dashboard');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      if (msg.includes('operation-not-allowed')) {
        setError(
          'Email/Password sign-in is not yet enabled in Firebase Console -> Authentication -> Sign-in method. Please sign in with Google or enable Email/Password.'
        );
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <PublicShell>
      <section className="max-w-md mx-auto px-6 py-16">
        <div className="p-7 rounded-xl border border-white/10 bg-[#11131C] space-y-6">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-semibold text-white">
              {resetMode ? 'Recover password' : 'Sign in to PersonaFlow'}
            </h1>
            <p className="text-sm text-zinc-400">
              {resetMode
                ? 'Enter your account email to receive a password reset link.'
                : 'Access your private portrait animation projects and studio tools.'}
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300 leading-relaxed">
              {error}
            </div>
          )}

          {notice && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 leading-relaxed">
              {notice}
            </div>
          )}

          {!resetMode && (
            <>
              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleLogin}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-white text-zinc-900 hover:bg-zinc-200 rounded-lg transition-colors disabled:opacity-50"
              >
                <LogIn className="w-4 h-4" />
                Continue with Google
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-white/10" />
                <span className="px-3 text-xs text-zinc-500">or email</span>
                <div className="flex-grow border-t border-white/10" />
              </div>
            </>
          )}

          <form onSubmit={handleEmailSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="block text-xs font-medium text-zinc-300">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#09090D] border border-white/10 text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            {!resetMode && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="login-password" className="block text-xs font-medium text-zinc-300">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setResetMode(true);
                      setError('');
                    }}
                    className="text-xs text-indigo-400 hover:text-indigo-300"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#09090D] border border-white/10 text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors disabled:opacity-50"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {loading
                ? 'Processing...'
                : resetMode
                ? 'Send Reset Link'
                : 'Sign In with Email'}
            </button>

            {resetMode && (
              <button
                type="button"
                onClick={() => setResetMode(false)}
                className="w-full text-center text-xs text-zinc-400 hover:text-white"
              >
                Back to Sign In
              </button>
            )}
          </form>

          <p className="text-xs text-zinc-400 text-center">
            Need a new workspace?{' '}
            <Link href="/register" className="text-indigo-400 hover:text-indigo-300 font-medium">
              Create an account
            </Link>
          </p>
        </div>
      </section>
    </PublicShell>
  );
}
