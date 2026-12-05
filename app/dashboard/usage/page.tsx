'use client';

import React, { useEffect, useState } from 'react';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { OperationType, handleFirestoreError } from '@/lib/firestore-errors';
import { useAuth } from '@/components/auth-provider';
import { DashboardShell } from '@/components/dashboard-shell';
import type { AnimationJobRecord, UsageLogRecord } from '@/lib/types';

export default function UsageHistoryPage() {
  const { user, profile, authReady } = useAuth();
  const [jobs, setJobs] = useState<AnimationJobRecord[]>([]);
  const [logs, setLogs] = useState<UsageLogRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!authReady || !user) return;
      setLoading(true);
      try {
        const [jobsSnap, logsSnap] = await Promise.all([
          getDocs(
            query(
              collection(db, 'jobs'),
              where('ownerId', '==', user.uid),
              limit(50)
            )
          ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'jobs')),
          getDocs(
            query(
              collection(db, 'usage_logs'),
              where('ownerId', '==', user.uid),
              limit(50)
            )
          ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'usage_logs')),
        ]);
        if (!active) return;
        const toMs = (t: unknown) =>
          t && typeof t === 'object' && 'toMillis' in t && typeof (t as { toMillis: () => number }).toMillis === 'function'
            ? (t as { toMillis: () => number }).toMillis()
            : 0;
        setJobs(
          jobsSnap.docs
            .map((d) => d.data() as AnimationJobRecord)
            .sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt))
        );
        setLogs(
          logsSnap.docs
            .map((d) => d.data() as UsageLogRecord)
            .sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt))
        );
      } catch (err) {
        console.error('Usage history error:', err);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [authReady, user]);

  return (
    <DashboardShell title="Usage History">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-white">Usage History</h1>
            <p className="text-sm text-zinc-400">
              Credit consumption ledger and inference job history.
            </p>
          </div>
          <div className="text-xs font-mono text-zinc-300">
            Remaining Balance: <span className="text-indigo-400">{profile?.creditsRemaining ?? 0}</span> /{' '}
            {profile?.creditsTotal ?? 50} credits
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#11131C] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/10">
            <h2 className="font-display text-sm font-semibold text-white">Animation Jobs</h2>
          </div>
          {loading ? (
            <div className="p-6 text-xs text-zinc-400">Loading job records...</div>
          ) : jobs.length === 0 ? (
            <div className="p-8 text-center text-sm text-zinc-400">No jobs recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-zinc-400">
                  <tr>
                    <th className="py-3 px-4 font-medium">Job ID</th>
                    <th className="py-3 px-4 font-medium">Type</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Progress</th>
                    <th className="py-3 px-4 font-medium text-right">Credits</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {jobs.map((job) => (
                    <tr key={job.id}>
                      <td className="py-3 px-4 font-mono text-zinc-200">{job.id}</td>
                      <td className="py-3 px-4 text-zinc-300">{job.jobType.replace('_', ' ')}</td>
                      <td className="py-3 px-4 capitalize text-zinc-300">{job.status}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-300">
                        {job.progress}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-300">
                        {job.creditsUsed}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {logs.length > 0 && (
          <div className="rounded-xl border border-white/10 bg-[#11131C] overflow-hidden">
            <div className="px-5 py-4 border-b border-white/10">
              <h2 className="font-display text-sm font-semibold text-white">Credit Ledger</h2>
            </div>
            <div className="divide-y divide-white/10">
              {logs.map((entry) => (
                <div key={entry.id} className="px-5 py-3 flex items-center justify-between text-xs">
                  <div>
                    <p className="text-white font-medium">{entry.action}</p>
                    <p className="text-zinc-400">{entry.details}</p>
                  </div>
                  <span className="font-mono tabular-nums text-zinc-200">
                    {entry.creditsDelta > 0 ? `+${entry.creditsDelta}` : entry.creditsDelta}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
