import React from 'react';
import Link from 'next/link';
import { DashboardShell } from '@/components/dashboard-shell';

const GUIDES = [
  {
    title: 'Supported Media Specifications',
    body: 'Reference portraits must be JPEG, PNG, or WebP at least 256x256 pixels (recommended 512x512 or 768x768) and under 10 MB. Driving videos must be MP4, WebM, or MOV under 100 MB.',
  },
  {
    title: 'Connecting PersonaLive GPU Inference',
    body: 'Deploy the FastAPI worker in /backend/ on a CUDA GPU server with pretrained PersonaLive weights, then set PERSONALIVE_API_URL and PERSONALIVE_API_KEY in server environment secrets.',
  },
  {
    title: 'Biometric Consent & Media Deletion',
    body: 'Only upload portraits you own or have explicit permission to animate. Deleting a project or asset in Media Library immediately purges both the binary file on disk and the Firestore metadata record.',
  },
];

export default function HelpCenterPage() {
  return (
    <DashboardShell title="Help Center">
      <div className="max-w-3xl space-y-6">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">Help Center</h1>
          <p className="text-sm text-zinc-400">
            Operational guides for studio workflows, GPU worker setup, and media privacy.
          </p>
        </div>

        <div className="space-y-4">
          {GUIDES.map((g) => (
            <div key={g.title} className="p-6 rounded-xl border border-white/10 bg-[#11131C] space-y-2">
              <h2 className="font-display text-base font-semibold text-white">{g.title}</h2>
              <p className="text-sm text-zinc-400 leading-relaxed">{g.body}</p>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-4 pt-2">
          <Link
            href="/docs"
            className="px-4 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg"
          >
            Technical Documentation
          </Link>
          <Link
            href="/contact"
            className="px-4 py-2 text-xs font-medium border border-white/15 hover:bg-white/5 text-zinc-200 rounded-lg"
          >
            Contact Support
          </Link>
        </div>
      </div>
    </DashboardShell>
  );
}
