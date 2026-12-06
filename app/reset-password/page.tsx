'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { authClient } from '@/lib/auth-client';
import { PublicShell } from '@/components/public-shell';

function ResetPasswordForm() {
  const params = useSearchParams();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setNotice('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (!token) {
      setError('This password reset link is invalid or expired. Request a new one.');
      return;
    }
    setLoading(true);
    try {
      const result = await authClient.resetPassword({ newPassword: password, token });
      if (result.error) throw new Error(result.error.message || 'Password reset failed.');
      setNotice('Your password has been updated. You can now sign in.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <PublicShell>
      <section className="max-w-md mx-auto px-6 py-16">
        <div className="p-7 rounded-xl border border-white/10 bg-[#11131C] space-y-5">
          <h1 className="font-display text-2xl font-semibold text-white">Choose a new password</h1>
          {error && <p className="p-3 rounded-lg bg-red-500/10 text-xs text-red-300">{error}</p>}
          {notice && <p className="p-3 rounded-lg bg-emerald-500/10 text-xs text-emerald-300">{notice}</p>}
          {!notice && <form onSubmit={submit} className="space-y-4">
            <label className="block text-xs text-zinc-300">New password
              <input type="password" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} className="mt-2 w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#09090D] border border-white/10 text-white" />
            </label>
            <button disabled={loading} className="w-full px-4 py-2.5 text-sm bg-indigo-600 text-white rounded-lg disabled:opacity-50">{loading ? 'Updating...' : 'Update password'}</button>
          </form>}
          <Link href="/login" className="block text-center text-xs text-indigo-400">Return to sign in</Link>
        </div>
      </section>
    </PublicShell>
  );
}

export default function ResetPasswordPage() {
  return <Suspense fallback={<div className="min-h-screen bg-[#09090D]" />}><ResetPasswordForm /></Suspense>;
}
