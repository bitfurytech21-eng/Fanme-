import React from 'react';
import Link from 'next/link';
import { PublicShell } from '@/components/public-shell';

const STAGES = [
  {
    num: '01',
    name: 'Private Portrait Ingestion',
    detail:
      'Upload a clean JPEG, PNG, or WebP portrait. The server validates magic bytes, file size, and explicit biometric consent before storing the asset inside your private UID folder.',
  },
  {
    num: '02',
    name: 'Reference Fusion on GPU',
    detail:
      'Trigger the Fuse Reference action. Next.js proxies your reference image to the PersonaLive Python FastAPI service, which encodes spatial appearance features into VRAM.',
  },
  {
    num: '03',
    name: 'Motion Conditioning (Offline or Live)',
    detail:
      'Choose either an uploaded driving video for Redis-backed batch rendering or your browser webcam stream for low-latency frame transfer.',
  },
  {
    num: '04',
    name: 'Review, Export & Retention Control',
    detail:
      'Preview rendered MP4 results directly in your project workspace, download exports, or permanently delete uploaded portraits and videos at any time.',
  },
];

export default function HowItWorksPage() {
  return (
    <PublicShell>
      <section className="max-w-5xl mx-auto px-6 py-16 space-y-12">
        <div className="space-y-3">
          <p className="text-xs font-medium text-blue-400">System Architecture</p>
          <h1 className="font-display text-4xl font-semibold text-white">
            How PersonaFlow orchestrates PersonaLive inference
          </h1>
          <p className="text-base text-zinc-400 leading-relaxed max-w-2xl">
            Frontend, API gateway, GPU inference worker, and private media storage run as cleanly separated services.
          </p>
        </div>

        <div className="space-y-4">
          {STAGES.map((stage) => (
            <div
              key={stage.num}
              className="p-6 rounded-xl border border-white/10 bg-[#11131C] grid grid-cols-1 md:grid-cols-12 gap-4 items-start"
            >
              <p className="md:col-span-2 font-mono text-sm text-indigo-400">Stage {stage.num}</p>
              <div className="md:col-span-10 space-y-1.5">
                <h2 className="font-display text-xl font-semibold text-white">{stage.name}</h2>
                <p className="text-sm text-zinc-400 leading-relaxed">{stage.detail}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="p-6 rounded-xl border border-white/10 bg-[#11131C] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              Self-hosting the Python GPU worker?
            </h3>
            <p className="text-sm text-zinc-400 mt-1">
              Review the FastAPI endpoints, CUDA requirements, and Redis worker setup in our documentation.
            </p>
          </div>
          <Link
            href="/docs"
            className="px-4 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg whitespace-nowrap shrink-0"
          >
            Read Documentation
          </Link>
        </div>
      </section>
    </PublicShell>
  );
}
