'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { Activity, Cpu, HardDrive, RefreshCw, Shield, ShieldAlert, Users } from 'lucide-react';
import { db } from '@/lib/firebase';
import { DEFAULT_PRICING_PLANS, formatBytes, generateSafeId } from '@/lib/plans';
import { OperationType, handleFirestoreError } from '@/lib/firestore-errors';
import { useAuth } from '@/components/auth-provider';
import { DashboardShell } from '@/components/dashboard-shell';
import type {
  AbuseReportRecord,
  AnimationJobRecord,
  InferenceServiceStatus,
  PlatformSettingsRecord,
  PricingPlanRecord,
  UserProfile,
} from '@/lib/types';

export default function AdminConsolePage() {
  const { user, authReady, isAdmin, authFetch } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [jobs, setJobs] = useState<AnimationJobRecord[]>([]);
  const [jobFilter, setJobFilter] = useState<'all' | 'failed' | 'processing'>('all');
  const [plans, setPlans] = useState<PricingPlanRecord[]>(DEFAULT_PRICING_PLANS);
  const [reports, setReports] = useState<AbuseReportRecord[]>([]);
  const [inquiries, setInquiries] = useState<
    Array<{ id: string; name: string; email: string; subject: string; message: string }>
  >([]);
  const [activities, setActivities] = useState<Array<{ id: string; action: string; summary: string }>>([]);
  const [gpuStatus, setGpuStatus] = useState<InferenceServiceStatus | null>(null);
  const [globalStorage, setGlobalStorage] = useState<{ totalBytes: number; fileCount: number } | null>(null);
  const [settings, setSettings] = useState<PlatformSettingsRecord>({
    id: 'global',
    maintenanceMode: false,
    allowNewRegistrations: true,
    defaultTrialCredits: 50,
    maxUploadMb: 100,
    retentionDays: 14,
  });
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);

  const logActivity = useCallback(
    async (action: string, targetType: string, targetId: string, summary: string) => {
      if (!user) return;
      const id = generateSafeId('act');
      await setDoc(doc(db, 'system_activity', id), {
        id,
        actorUid: user.uid,
        action,
        targetType,
        targetId,
        summary,
        createdAt: serverTimestamp(),
      });
    },
    [user]
  );

  const loadAdminData = useCallback(async () => {
    if (!authReady || !user || !isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [
        usersSnap,
        jobsSnap,
        plansSnap,
        reportsSnap,
        inqSnap,
        actSnap,
        settingsSnap,
        gpuRes,
        storageRes,
      ] = await Promise.all([
        getDocs(query(collection(db, 'users'), limit(50))).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'users')
        ),
        getDocs(query(collection(db, 'jobs'), orderBy('updatedAt', 'desc'), limit(50))).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'jobs')
        ),
        getDocs(collection(db, 'plans')),
        getDocs(query(collection(db, 'abuse_reports'), orderBy('createdAt', 'desc'), limit(30))),
        getDocs(query(collection(db, 'contact_inquiries'), orderBy('createdAt', 'desc'), limit(30))),
        getDocs(query(collection(db, 'system_activity'), orderBy('createdAt', 'desc'), limit(30))),
        getDocs(collection(db, 'platform_settings')),
        fetch('/api/inference/status').then((r) => r.json() as Promise<InferenceServiceStatus>),
        authFetch('/api/media/usage?scope=global').then((r) => r.json()),
      ]);

      setUsers(usersSnap.docs.map((d) => d.data() as UserProfile));
      setJobs(jobsSnap.docs.map((d) => d.data() as AnimationJobRecord));
      if (!plansSnap.empty) {
        setPlans(plansSnap.docs.map((d) => d.data() as PricingPlanRecord));
      }
      setReports(reportsSnap.docs.map((d) => d.data() as AbuseReportRecord));
      setInquiries(
        inqSnap.docs.map(
          (d) => d.data() as { id: string; name: string; email: string; subject: string; message: string }
        )
      );
      setActivities(
        actSnap.docs.map((d) => d.data() as { id: string; action: string; summary: string })
      );
      if (!settingsSnap.empty) {
        setSettings(settingsSnap.docs[0].data() as PlatformSettingsRecord);
      }
      setGpuStatus(gpuRes);
      setGlobalStorage(storageRes);
    } catch (err) {
      console.error('Admin load error:', err);
    } finally {
      setLoading(false);
    }
  }, [authReady, user, isAdmin, authFetch]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) void loadAdminData();
    });
    return () => {
      cancelled = true;
    };
  }, [loadAdminData]);

  if (authReady && !isAdmin) {
    return (
      <DashboardShell title="Restricted">
        <div className="max-w-lg p-6 rounded-xl border border-red-500/30 bg-red-500/10 space-y-2">
          <div className="flex items-center gap-2 text-red-300 font-medium text-sm">
            <Shield className="w-4 h-4" />
            Administrator Access Required
          </div>
          <p className="text-xs text-zinc-300">
            Your account does not hold verified administrator privileges.
          </p>
        </div>
      </DashboardShell>
    );
  }

  async function handleToggleUserStatus(target: UserProfile) {
    const nextStatus = target.status === 'active' ? 'suspended' : 'active';
    await updateDoc(doc(db, 'users', target.uid), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    await logActivity('user_status_changed', 'user', target.uid, `Set ${target.email} to ${nextStatus}`);
    setNotice(`Updated ${target.email} status to ${nextStatus}.`);
    await loadAdminData();
  }

  async function handleAdjustCredits(target: UserProfile, delta: number) {
    const nextCredits = Math.max(0, (target.creditsRemaining || 0) + delta);
    await updateDoc(doc(db, 'users', target.uid), {
      creditsRemaining: nextCredits,
      creditsTotal: Math.max(target.creditsTotal || 0, nextCredits),
      updatedAt: serverTimestamp(),
    });
    await logActivity(
      'credits_adjusted',
      'user',
      target.uid,
      `Adjusted ${target.email} credits to ${nextCredits}`
    );
    setNotice(`Updated ${target.email} credits to ${nextCredits}.`);
    await loadAdminData();
  }

  async function handleRefreshGpuStatus() {
    const fresh = (await fetch('/api/inference/status').then((r) =>
      r.json()
    )) as InferenceServiceStatus;
    setGpuStatus(fresh);
    setNotice('Refreshed PersonaLive GPU inference status.');
  }

  async function handleSyncPlans() {
    for (const plan of plans) {
      await setDoc(doc(db, 'plans', plan.id), {
        ...plan,
        updatedAt: serverTimestamp(),
      });
    }
    await logActivity('plans_updated', 'plans', 'all', 'Synchronized pricing plans catalog');
    setNotice('Pricing plans saved to Firestore.');
    await loadAdminData();
  }

  async function handleUpdateReportStatus(reportId: string, status: AbuseReportRecord['status']) {
    await updateDoc(doc(db, 'abuse_reports', reportId), {
      status,
      updatedAt: serverTimestamp(),
    });
    await logActivity('report_reviewed', 'abuse_report', reportId, `Marked report ${reportId} as ${status}`);
    setNotice(`Report ${reportId} updated to ${status}.`);
    await loadAdminData();
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    await setDoc(doc(db, 'platform_settings', 'global'), {
      ...settings,
      id: 'global',
      updatedAt: serverTimestamp(),
    });
    await logActivity('settings_updated', 'platform_settings', 'global', 'Updated global platform settings');
    setNotice('Platform settings saved.');
    await loadAdminData();
  }

  const failedJobs = jobs.filter((j) => j.status === 'failed');
  const filteredJobs = jobs.filter((j) => {
    if (jobFilter === 'failed') return j.status === 'failed';
    if (jobFilter === 'processing') return j.status === 'processing' || j.status === 'queued';
    return true;
  });

  return (
    <DashboardShell title="Admin Console">
      <div className="space-y-8">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">Administrator Console</h1>
          <p className="text-sm text-zinc-400">
            Role-restricted operations for users, credits, plans, GPU services, storage, and safety.
          </p>
        </div>

        {notice && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
            {notice}
          </div>
        )}

        {/* Top System KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 rounded-xl border border-white/10 bg-[#11131C] space-y-1">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <Users className="w-3.5 h-3.5" /> Registered Users
            </div>
            <p className="font-mono tabular-nums text-2xl font-semibold text-white">
              {loading ? '—' : users.length}
            </p>
          </div>
          <div className="p-5 rounded-xl border border-white/10 bg-[#11131C] space-y-1">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <Activity className="w-3.5 h-3.5" /> Jobs / Failures
            </div>
            <p className="font-mono tabular-nums text-2xl font-semibold text-white">
              {loading ? '—' : `${jobs.length} / ${failedJobs.length}`}
            </p>
          </div>
          <div className="p-5 rounded-xl border border-white/10 bg-[#11131C] space-y-1">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5" /> GPU Worker
              </span>
              <button
                type="button"
                aria-label="Refresh GPU health"
                onClick={() => void handleRefreshGpuStatus()}
                className="text-zinc-400 hover:text-white"
              >
                <RefreshCw className="w-3 h-3" />
              </button>
            </div>
            <p className="text-sm font-medium text-white pt-1">
              {gpuStatus?.configured && gpuStatus?.reachable
                ? gpuStatus.gpuName || 'Connected'
                : 'Not Configured'}
            </p>
          </div>
          <div className="p-5 rounded-xl border border-white/10 bg-[#11131C] space-y-1">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <HardDrive className="w-3.5 h-3.5" /> Media Storage
            </div>
            <p className="font-mono tabular-nums text-xl font-semibold text-white pt-0.5">
              {globalStorage ? `${formatBytes(globalStorage.totalBytes)} (${globalStorage.fileCount})` : '—'}
            </p>
          </div>
        </div>

        {/* Users & Credits */}
        <div className="rounded-xl border border-white/10 bg-[#11131C] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/10">
            <h2 className="font-display text-base font-semibold text-white">
              Users, Subscriptions &amp; Credits
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-zinc-400">
                <tr>
                  <th className="py-3 px-4 font-medium">User</th>
                  <th className="py-3 px-4 font-medium">Role</th>
                  <th className="py-3 px-4 font-medium">Plan</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Credits</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {users.map((u) => (
                  <tr key={u.uid}>
                    <td className="py-3 px-4">
                      <p className="text-white font-medium">{u.displayName}</p>
                      <p className="text-zinc-500">{u.email}</p>
                    </td>
                    <td className="py-3 px-4 capitalize text-zinc-300">{u.role}</td>
                    <td className="py-3 px-4 capitalize text-zinc-300">{u.planId}</td>
                    <td className="py-3 px-4 capitalize text-zinc-300">{u.status}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-white">
                      {u.creditsRemaining}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void handleAdjustCredits(u, 50)}
                        className="px-2.5 py-1 bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 rounded"
                      >
                        +50 Credits
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleAdjustCredits(u, -25)}
                        className="px-2.5 py-1 border border-white/15 hover:bg-white/5 text-zinc-300 rounded"
                      >
                        -25
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleUserStatus(u)}
                        className="px-2.5 py-1 border border-white/15 hover:bg-white/5 text-zinc-200 rounded"
                      >
                        {u.status === 'active' ? 'Suspend' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Animation Jobs & Processing Failures Monitor */}
        <div className="rounded-xl border border-white/10 bg-[#11131C] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-white">
              Animation Jobs &amp; Processing Failures
            </h2>
            <div className="inline-flex items-center p-1 rounded-lg bg-[#09090D] border border-white/10">
              {(['all', 'processing', 'failed'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setJobFilter(tab)}
                  className={`px-3 py-1 text-xs rounded capitalize ${
                    jobFilter === tab ? 'bg-indigo-600 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
          {filteredJobs.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-400">
              No animation jobs match the selected filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-zinc-400">
                  <tr>
                    <th className="py-3 px-4 font-medium">Job ID</th>
                    <th className="py-3 px-4 font-medium">Owner UID</th>
                    <th className="py-3 px-4 font-medium">Type</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium">Error</th>
                    <th className="py-3 px-4 font-medium text-right">Progress</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {filteredJobs.map((job) => (
                    <tr key={job.id}>
                      <td className="py-3 px-4 font-mono text-zinc-200">{job.id}</td>
                      <td className="py-3 px-4 font-mono text-zinc-400">{job.ownerId}</td>
                      <td className="py-3 px-4 text-zinc-300">{job.jobType}</td>
                      <td className="py-3 px-4 capitalize text-zinc-200">{job.status}</td>
                      <td className="py-3 px-4 text-red-300">{job.errorMessage || '—'}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-200">
                        {job.progress}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Pricing Plans & Platform Settings */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-6 rounded-xl border border-white/10 bg-[#11131C] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-white">
                Manage Pricing Plans
              </h2>
              <button
                type="button"
                onClick={() => void handleSyncPlans()}
                className="px-3 py-1.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg"
              >
                Save Plans
              </button>
            </div>
            <div className="space-y-3">
              {plans.map((p, idx) => (
                <div
                  key={p.id}
                  className="p-3 rounded-lg bg-[#09090D] border border-white/10 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-white">{p.name}</span>
                    <span className="font-mono text-zinc-400">Max {p.maxFps} FPS</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="space-y-1">
                      <span className="text-[11px] text-zinc-500">Monthly $</span>
                      <input
                        type="number"
                        value={p.monthlyPriceUsd}
                        onChange={(e) => {
                          const next = [...plans];
                          next[idx] = { ...p, monthlyPriceUsd: Number(e.target.value) };
                          setPlans(next);
                        }}
                        className="w-full px-2 py-1 rounded bg-[#11131C] border border-white/10 text-white font-mono"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-zinc-500">Annual $</span>
                      <input
                        type="number"
                        value={p.annualPriceUsd}
                        onChange={(e) => {
                          const next = [...plans];
                          next[idx] = { ...p, annualPriceUsd: Number(e.target.value) };
                          setPlans(next);
                        }}
                        className="w-full px-2 py-1 rounded bg-[#11131C] border border-white/10 text-white font-mono"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-zinc-500">Credits/mo</span>
                      <input
                        type="number"
                        value={p.monthlyCredits}
                        onChange={(e) => {
                          const next = [...plans];
                          next[idx] = { ...p, monthlyCredits: Number(e.target.value) };
                          setPlans(next);
                        }}
                        className="w-full px-2 py-1 rounded bg-[#11131C] border border-white/10 text-white font-mono"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <form
            onSubmit={handleSaveSettings}
            className="p-6 rounded-xl border border-white/10 bg-[#11131C] space-y-4"
          >
            <h2 className="font-display text-base font-semibold text-white">Platform Settings</h2>
            <div className="grid grid-cols-2 gap-4 text-xs">
              <label className="flex items-center gap-2 text-zinc-300">
                <input
                  type="checkbox"
                  checked={settings.maintenanceMode}
                  onChange={(e) => setSettings({ ...settings, maintenanceMode: e.target.checked })}
                />
                Maintenance Mode
              </label>
              <label className="flex items-center gap-2 text-zinc-300">
                <input
                  type="checkbox"
                  checked={settings.allowNewRegistrations}
                  onChange={(e) =>
                    setSettings({ ...settings, allowNewRegistrations: e.target.checked })
                  }
                />
                Allow Registrations
              </label>
              <div className="space-y-1">
                <span className="text-zinc-400">Default Trial Credits</span>
                <input
                  type="number"
                  value={settings.defaultTrialCredits}
                  onChange={(e) =>
                    setSettings({ ...settings, defaultTrialCredits: Number(e.target.value) })
                  }
                  className="w-full px-3 py-1.5 rounded bg-[#09090D] border border-white/10 text-white font-mono"
                />
              </div>
              <div className="space-y-1">
                <span className="text-zinc-400">Max Upload (MB)</span>
                <input
                  type="number"
                  value={settings.maxUploadMb}
                  onChange={(e) =>
                    setSettings({ ...settings, maxUploadMb: Number(e.target.value) })
                  }
                  className="w-full px-3 py-1.5 rounded bg-[#09090D] border border-white/10 text-white font-mono"
                />
              </div>
              <div className="space-y-1">
                <span className="text-zinc-400">Retention Window (Days)</span>
                <input
                  type="number"
                  value={settings.retentionDays}
                  onChange={(e) =>
                    setSettings({ ...settings, retentionDays: Number(e.target.value) })
                  }
                  className="w-full px-3 py-1.5 rounded bg-[#09090D] border border-white/10 text-white font-mono"
                />
              </div>
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg"
            >
              Save Settings
            </button>
          </form>
        </div>

        {/* Abuse Reports & System Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-6 rounded-xl border border-white/10 bg-[#11131C] space-y-4">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              <h2 className="font-display text-base font-semibold text-white">Abuse Reports</h2>
            </div>
            {reports.length === 0 ? (
              <p className="text-xs text-zinc-400">No abuse reports submitted.</p>
            ) : (
              <div className="space-y-3">
                {reports.map((rep) => (
                  <div
                    key={rep.id}
                    className="p-3 rounded-lg bg-[#09090D] border border-white/10 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-white">{rep.reason}</span>
                      <span className="capitalize text-amber-300">{rep.status}</span>
                    </div>
                    <p className="text-zinc-400">{rep.details}</p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleUpdateReportStatus(rep.id, 'reviewing')}
                        className="px-2.5 py-1 bg-amber-500/20 text-amber-300 rounded"
                      >
                        Reviewing
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleUpdateReportStatus(rep.id, 'resolved')}
                        className="px-2.5 py-1 bg-emerald-500/20 text-emerald-300 rounded"
                      >
                        Resolve
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleUpdateReportStatus(rep.id, 'dismissed')}
                        className="px-2.5 py-1 bg-white/10 text-zinc-300 rounded"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-6 rounded-xl border border-white/10 bg-[#11131C] space-y-4">
            <h2 className="font-display text-base font-semibold text-white">
              System Activity &amp; Inquiries
            </h2>
            <div className="space-y-2 text-xs">
              {activities.length === 0 && inquiries.length === 0 && (
                <p className="text-zinc-400">No activity events or inquiries yet.</p>
              )}
              {activities.slice(0, 6).map((act) => (
                <div key={act.id} className="p-2.5 rounded bg-[#09090D] border border-white/10">
                  <span className="font-mono text-indigo-400">{act.action}</span>
                  <span className="mx-2 text-zinc-600">·</span>
                  <span className="text-zinc-300">{act.summary}</span>
                </div>
              ))}
              {inquiries.slice(0, 4).map((inq) => (
                <div key={inq.id} className="p-2.5 rounded bg-[#09090D] border border-white/10">
                  <p className="text-white font-medium">{inq.subject}</p>
                  <p className="text-zinc-400">
                    {inq.name} ({inq.email}) — {inq.message}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
