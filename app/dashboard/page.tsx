'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { ArrowRight, Cpu, CreditCard, Film, FolderKanban, Radio, Upload } from 'lucide-react';
import { db } from '@/lib/firebase';
import { formatBytes } from '@/lib/plans';
import { OperationType, handleFirestoreError } from '@/lib/firestore-errors';
import { useAuth } from '@/components/auth-provider';
import { DashboardShell } from '@/components/dashboard-shell';
import { SecureMedia } from '@/components/secure-media';
import type {
  AnimationJobRecord,
  InferenceServiceStatus,
  MediaAssetRecord,
  ProjectRecord,
} from '@/lib/types';

export default function DashboardOverviewPage() {
  const { user, profile, authReady } = useAuth();
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [jobs, setJobs] = useState<AnimationJobRecord[]>([]);
  const [generatedVideos, setGeneratedVideos] = useState<MediaAssetRecord[]>([]);
  const [inferenceStatus, setInferenceStatus] = useState<InferenceServiceStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!authReady || !user) return;
      try {
        const projQuery = query(
          collection(db, 'projects'),
          where('ownerId', '==', user.uid),
          limit(50)
        );
        const jobsQuery = query(
          collection(db, 'jobs'),
          where('ownerId', '==', user.uid),
          limit(50)
        );
        const mediaQuery = query(
          collection(db, 'media_assets'),
          where('ownerId', '==', user.uid),
          limit(50)
        );

        const [projSnap, jobsSnap, mediaSnap, statusRes] = await Promise.all([
          getDocs(projQuery).catch((err) => handleFirestoreError(err, OperationType.LIST, 'projects')),
          getDocs(jobsQuery).catch((err) => handleFirestoreError(err, OperationType.LIST, 'jobs')),
          getDocs(mediaQuery).catch((err) => handleFirestoreError(err, OperationType.LIST, 'media_assets')),
          fetch('/api/inference/status').then((r) => r.json() as Promise<InferenceServiceStatus>),
        ]);

        if (!active) return;
        const toMs = (t: unknown) =>
          t &&
          typeof t === 'object' &&
          'toMillis' in t &&
          typeof (t as { toMillis: () => number }).toMillis === 'function'
            ? (t as { toMillis: () => number }).toMillis()
            : 0;

        setProjects(
          projSnap.docs
            .map((d) => d.data() as ProjectRecord)
            .sort((a, b) => toMs(b.updatedAt) - toMs(a.updatedAt))
        );
        setJobs(
          jobsSnap.docs
            .map((d) => d.data() as AnimationJobRecord)
            .sort((a, b) => toMs(b.updatedAt) - toMs(a.updatedAt))
        );
        setGeneratedVideos(
          mediaSnap.docs
            .map((d) => d.data() as MediaAssetRecord)
            .filter((a) => a.kind === 'generated_video')
            .sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt))
        );
        setInferenceStatus(statusRes);
      } catch (err) {
        console.error('Overview load error:', err);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [authReady, user]);

  const completedCount = jobs.filter((j) => j.status === 'completed').length;
  const activeCount = jobs.filter((j) => j.status === 'queued' || j.status === 'processing').length;

  return (
    <DashboardShell title="Overview">
      <div className="space-y-8">
        {/* Welcome & Quick Action */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
              Welcome back, {profile?.displayName || user?.displayName || 'Creator'}
            </h1>
            <p className="text-sm text-zinc-400">
              Plan: <span className="text-zinc-200 capitalize">{profile?.planId || 'free'}</span>
              <span className="mx-2 text-zinc-600">·</span>
              Account Status: <span className="text-zinc-200 capitalize">{profile?.status || 'active'}</span>
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard/live"
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-white/15 hover:bg-white/5 text-zinc-200 rounded-lg whitespace-nowrap"
            >
              <Radio className="w-3.5 h-3.5 text-cyan-400" />
              Live Studio
            </Link>
            <Link
              href="/dashboard/studio"
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Quick-Start Animation
            </Link>
          </div>
        </div>

        {/* GPU Service Status Notice */}
        {inferenceStatus && (
          <div
            className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              inferenceStatus.configured && inferenceStatus.reachable
                ? 'border-emerald-500/30 bg-emerald-500/10'
                : 'border-amber-500/30 bg-amber-500/10'
            }`}
          >
            <div className="flex items-start gap-3">
              <Cpu className="w-4 h-4 mt-0.5 shrink-0 text-zinc-200" />
              <div className="space-y-0.5">
                <p className="text-xs font-medium text-white">
                  {inferenceStatus.configured
                    ? inferenceStatus.reachable
                      ? 'PersonaLive GPU Inference Connected'
                      : 'PersonaLive GPU Worker Unreachable'
                    : 'PersonaLive GPU Inference: Not Configured'}
                </p>
                <p className="text-xs text-zinc-300">{inferenceStatus.message}</p>
              </div>
            </div>
            <Link
              href="/docs"
              className="text-xs font-medium text-white underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Setup Guide
            </Link>
          </div>
        )}

        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 rounded-xl border border-white/10 bg-[#11131C] space-y-1">
            <p className="text-xs text-zinc-400">Total Projects</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-white">
              {loading ? '—' : projects.length}
            </p>
          </div>
          <div className="p-5 rounded-xl border border-white/10 bg-[#11131C] space-y-1">
            <p className="text-xs text-zinc-400">Completed Animations</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-white">
              {loading ? '—' : completedCount}
            </p>
          </div>
          <div className="p-5 rounded-xl border border-white/10 bg-[#11131C] space-y-1">
            <p className="text-xs text-zinc-400">Processing Jobs</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-white">
              {loading ? '—' : activeCount}
            </p>
          </div>
          <div className="p-5 rounded-xl border border-white/10 bg-[#11131C] space-y-1">
            <p className="text-xs text-zinc-400">Available Credits</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-indigo-400">
              {profile?.creditsRemaining ?? 0}
            </p>
          </div>
        </div>

        {/* Recent Projects & Recent Generated Videos */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-white/10 bg-[#11131C] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-white">Recent Projects</h2>
              <Link
                href="/dashboard/projects"
                className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300"
              >
                View all
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {loading ? (
              <div className="space-y-2">
                <div className="h-12 bg-white/5 rounded-lg animate-pulse" />
                <div className="h-12 bg-white/5 rounded-lg animate-pulse" />
              </div>
            ) : projects.length === 0 ? (
              <div className="py-8 text-center space-y-3">
                <FolderKanban className="w-6 h-6 text-zinc-500 mx-auto" />
                <p className="text-sm text-zinc-400">No portrait projects created yet.</p>
                <Link
                  href="/dashboard/studio"
                  className="inline-flex px-4 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg"
                >
                  Create First Project
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-white/10">
                {projects.slice(0, 5).map((proj) => (
                  <div key={proj.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">{proj.name}</p>
                      <p className="text-xs text-zinc-400">
                        {proj.referenceFused ? 'Reference Fused' : 'Awaiting Fusion'} ·{' '}
                        <span className="capitalize">{proj.status.replace('_', ' ')}</span>
                      </p>
                    </div>
                    <Link
                      href={`/dashboard/studio?projectId=${encodeURIComponent(proj.id)}`}
                      className="text-xs font-medium text-indigo-400 hover:text-indigo-300 whitespace-nowrap"
                    >
                      Open
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-white/10 bg-[#11131C] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-white">
                Recent Generated Videos
              </h2>
              <Link
                href="/dashboard/library"
                className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300"
              >
                Media Library
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {loading ? (
              <div className="space-y-2">
                <div className="h-12 bg-white/5 rounded-lg animate-pulse" />
                <div className="h-12 bg-white/5 rounded-lg animate-pulse" />
              </div>
            ) : generatedVideos.length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <Film className="w-6 h-6 text-zinc-500 mx-auto" />
                <p className="text-sm text-zinc-400">
                  No generated animations yet. Render an animation in Animation Studio.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {generatedVideos.slice(0, 2).map((video) => (
                  <div
                    key={video.id}
                    className="rounded-lg border border-white/10 bg-[#09090D] overflow-hidden"
                  >
                    <div className="aspect-video w-full bg-black">
                      <SecureMedia
                        storageKey={video.storageKey}
                        mimeType={video.mimeType}
                        kind="video"
                        alt={video.filename}
                      />
                    </div>
                    <div className="p-2.5 flex items-center justify-between text-xs text-zinc-400">
                      <span className="truncate">{video.filename}</span>
                      <span className="font-mono shrink-0 ml-2">{formatBytes(video.sizeBytes)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Account & Subscription Summary */}
        <div className="p-6 rounded-xl border border-white/10 bg-[#11131C] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CreditCard className="w-5 h-5 text-indigo-400 mt-0.5 shrink-0" />
            <div className="space-y-1">
              <h2 className="font-display text-base font-semibold text-white">
                Account &amp; Subscription
              </h2>
              <p className="text-xs text-zinc-400">
                Active Tier: <span className="text-white capitalize">{profile?.planId || 'free'}</span>
                <span className="mx-2 text-zinc-600">·</span>
                Quota: <span className="font-mono text-zinc-200">{profile?.creditsRemaining ?? 0} / {profile?.creditsTotal ?? 50} credits</span>
                <span className="mx-2 text-zinc-600">·</span>
                Email Verified: <span className="text-zinc-200">{user?.emailVerified ? 'Yes' : 'Pending'}</span>
              </p>
            </div>
          </div>
          <Link
            href="/dashboard/billing"
            className="px-4 py-2 text-xs font-medium border border-white/15 hover:bg-white/5 text-white rounded-lg whitespace-nowrap shrink-0"
          >
            Manage Subscription
          </Link>
        </div>
      </div>
    </DashboardShell>
  );
}
