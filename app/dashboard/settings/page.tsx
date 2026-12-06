'use client';

import React, { useState } from 'react';
import { doc, serverTimestamp, setDoc } from '@/lib/neon-store';
import { db } from '@/lib/neon-store';
import { generateSafeId } from '@/lib/plans';
import { useAuth } from '@/components/auth-provider';
import { DashboardShell } from '@/components/dashboard-shell';
import { CheckCircle2, KeyRound, ShieldAlert } from 'lucide-react';

export default function SettingsPage() {
  const { user, profile, updateDisplayName, sendPasswordReset, resendVerification, refreshProfile, logout } = useAuth();
  const [displayName, setDisplayName] = useState(profile?.displayName || user?.displayName || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');
  const [profileError, setProfileError] = useState('');

  const [reportProjectId, setReportProjectId] = useState('');
  const [reportReason, setReportReason] = useState('Unauthorized likeness use');
  const [reportDetails, setReportDetails] = useState('');
  const [reportNotice, setReportNotice] = useState('');

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileError('');
    setProfileNotice('');
    setSavingProfile(true);
    try {
      await updateDisplayName(displayName);
      setProfileNotice('Profile updated.');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleResetPassword() {
    if (!user?.email) return;
    setProfileError('');
    setProfileNotice('');
    try {
      await sendPasswordReset(user.email);
      setProfileNotice(`Password reset email sent to ${user.email}.`);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to send reset email.');
    }
  }

  async function handleVerifyEmail() {
    setProfileError('');
    setProfileNotice('');
    try {
      await resendVerification();
      setProfileNotice('Verification email sent. Check your inbox and click Refresh Status.');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to send verification email.');
    }
  }

  async function handleSubmitReport(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !user.emailVerified || reportDetails.trim().length < 10) return;
    setReportNotice('');
    const id = generateSafeId('rep');
    await setDoc(doc(db, 'abuse_reports', id), {
      id,
      reporterUid: user.uid,
      targetProjectId: reportProjectId.trim().slice(0, 128),
      reason: reportReason,
      details: reportDetails.trim().slice(0, 1000),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setReportProjectId('');
    setReportDetails('');
    setReportNotice('Trust & safety report submitted to platform administrators.');
  }

  const providers = user?.providerData?.map((p) => p.providerId).join(', ') || 'password';

  return (
    <DashboardShell title="Settings">
      <div className="max-w-3xl space-y-8">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">Account Settings</h1>
          <p className="text-sm text-zinc-400">
            Manage profile details, active session security, and trust &amp; safety reporting.
          </p>
        </div>

        {/* Profile Form */}
        <form
          onSubmit={handleSaveProfile}
          className="p-6 rounded-xl border border-white/10 bg-[#11131C] space-y-5"
        >
          <h2 className="font-display text-base font-semibold text-white">Profile &amp; Account</h2>

          {profileError && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {profileError}
            </div>
          )}
          {profileNotice && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>{profileNotice}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="set-name" className="block text-xs font-medium text-zinc-300">
                Display Name
              </label>
              <input
                id="set-name"
                type="text"
                required
                maxLength={100}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#09090D] border border-white/10 text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">Email Address</label>
              <input
                type="text"
                disabled
                value={user?.email || ''}
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#09090D] border border-white/10 text-zinc-400"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={savingProfile}
              className="px-4 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg"
            >
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
            <button
              type="button"
              onClick={() => void handleResetPassword()}
              className="px-4 py-2 text-xs font-medium border border-white/15 hover:bg-white/5 text-zinc-200 rounded-lg"
            >
              Send Password Reset Email
            </button>
            {!user?.emailVerified && (
              <>
                <button
                  type="button"
                  onClick={() => void handleVerifyEmail()}
                  className="px-4 py-2 text-xs font-medium bg-amber-500/20 text-amber-200 border border-amber-500/30 rounded-lg"
                >
                  Send Verification Email
                </button>
                <button
                  type="button"
                  onClick={() => void refreshProfile()}
                  className="px-4 py-2 text-xs font-medium border border-white/15 text-white rounded-lg"
                >
                  Refresh Status
                </button>
              </>
            )}
          </div>
        </form>

        {/* Session Management */}
        <div className="p-6 rounded-xl border border-white/10 bg-[#11131C] space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-indigo-400" />
            <h2 className="font-display text-base font-semibold text-white">Session Management</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-lg bg-[#09090D] border border-white/10 space-y-1">
              <p className="text-zinc-500">Auth Provider</p>
              <p className="font-mono text-zinc-200">{providers}</p>
            </div>
            <div className="p-3.5 rounded-lg bg-[#09090D] border border-white/10 space-y-1">
              <p className="text-zinc-500">Email Verification</p>
              <p className="text-zinc-200">{user?.emailVerified ? 'Verified' : 'Unverified'}</p>
            </div>
            <div className="p-3.5 rounded-lg bg-[#09090D] border border-white/10 space-y-1">
              <p className="text-zinc-500">Account Created</p>
              <p className="font-mono text-zinc-200">{user?.metadata.creationTime || '—'}</p>
            </div>
            <div className="p-3.5 rounded-lg bg-[#09090D] border border-white/10 space-y-1">
              <p className="text-zinc-500">Last Sign-In</p>
              <p className="font-mono text-zinc-200">{user?.metadata.lastSignInTime || '—'}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void logout()}
            className="px-4 py-2 text-xs font-medium border border-red-500/20 text-red-400 hover:bg-red-500/10 rounded-lg"
          >
            Sign Out Current Session
          </button>
        </div>

        {/* Trust & Safety Abuse Report */}
        <form
          onSubmit={handleSubmitReport}
          className="p-6 rounded-xl border border-white/10 bg-[#11131C] space-y-4"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            <h2 className="font-display text-base font-semibold text-white">
              Report Unauthorized Impersonation or Abuse
            </h2>
          </div>

          {reportNotice && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
              {reportNotice}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="rep-reason" className="block text-xs font-medium text-zinc-300">
                Reason
              </label>
              <select
                id="rep-reason"
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full px-3.5 py-2 text-xs rounded-lg bg-[#09090D] border border-white/10 text-white"
              >
                <option value="Unauthorized likeness use">Unauthorized likeness use</option>
                <option value="Deceptive impersonation">Deceptive impersonation</option>
                <option value="Privacy or security concern">Privacy or security concern</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="rep-proj" className="block text-xs font-medium text-zinc-300">
                Reference Project ID (optional)
              </label>
              <input
                id="rep-proj"
                type="text"
                value={reportProjectId}
                onChange={(e) => setReportProjectId(e.target.value)}
                className="w-full px-3.5 py-2 text-xs rounded-lg bg-[#09090D] border border-white/10 text-white"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="rep-details" className="block text-xs font-medium text-zinc-300">
              Details
            </label>
            <textarea
              id="rep-details"
              rows={3}
              required
              minLength={10}
              maxLength={1000}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              className="w-full px-3.5 py-2 text-xs rounded-lg bg-[#09090D] border border-white/10 text-white"
            />
          </div>

          <button
            type="submit"
            className="px-4 py-2 text-xs font-medium border border-white/15 hover:bg-white/5 text-white rounded-lg"
          >
            Submit Report
          </button>
        </form>
      </div>
    </DashboardShell>
  );
}
