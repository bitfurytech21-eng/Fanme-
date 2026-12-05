import React from 'react';
import Link from 'next/link';
import { PublicShell } from '@/components/public-shell';
import { Cpu, Film, FolderKanban, Lock, Radio, ShieldAlert } from 'lucide-react';

const FEATURES = [
  {
    icon: Cpu,
    title: 'Reference Feature Fusion',
    desc: 'Pre-encode a single portrait photo into GPU latent memory via PersonaLive so every driving frame renders rapidly without per-frame identity drift.',
  },
  {
    icon: Film,
    title: 'Offline Driving Video Synthesis',
    desc: 'Upload MP4, WebM, or MOV driving footage, configure FPS (24–60), resolution, and motion intensity, and manage queued Redis jobs.',
  },
  {
    icon: Radio,
    title: 'Live Webcam Portrait Studio',
    desc: 'Capture camera input directly in the browser and stream pose tensors over WebSocket to a connected CUDA inference worker.',
  },
  {
    icon: FolderKanban,
    title: 'Private Project & Media Library',
    desc: 'Organize portraits, driving clips, and exported videos inside per-user projects with instant search, filtering, and permanent deletion.',
  },
  {
    icon: Lock,
    title: 'Verified Identity & Isolation',
    desc: 'Magic-byte upload checks, bearer-authenticated media endpoints, and Firestore security rules ensure strict tenant isolation.',
  },
  {
    icon: ShieldAlert,
    title: 'Consent Attestation & Governance',
    desc: 'Mandatory likeness rights confirmation on every upload plus administrator moderation queues for abuse reports.',
  },
];

export default function FeaturesPage() {
  return (
    <PublicShell>
      <section className="max-w-7xl mx-auto px-6 py-16 space-y-12">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-medium text-indigo-400">Platform Capabilities</p>
          <h1 className="font-display text-4xl font-semibold text-white">
            Production tooling for live and offline portrait animation
          </h1>
          <p className="text-base text-zinc-400 leading-relaxed">
            Every workflow connects directly to authenticated storage, Firestore persistence, and the PersonaLive inference worker API.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="p-6 rounded-xl border border-white/10 bg-[#11131C] space-y-3"
              >
                <Icon className="w-5 h-5 text-indigo-400" />
                <h2 className="font-display text-lg font-semibold text-white">{feat.title}</h2>
                <p className="text-sm text-zinc-400 leading-relaxed">{feat.desc}</p>
              </div>
            );
          })}
        </div>

        <div className="pt-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-zinc-400">
            Ready to configure your first portrait project?
          </p>
          <Link
            href="/dashboard/studio"
            className="px-5 py-2.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors"
          >
            Launch Animation Studio
          </Link>
        </div>
      </section>
    </PublicShell>
  );
}
