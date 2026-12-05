import React from 'react';
import Link from 'next/link';
import { PublicShell } from '@/components/public-shell';

export default function AboutPage() {
  return (
    <PublicShell>
      <section className="max-w-4xl mx-auto px-6 py-16 space-y-10">
        <div className="space-y-3">
          <p className="text-xs font-medium text-indigo-400">About PersonaFlow</p>
          <h1 className="font-display text-4xl font-semibold text-white">
            Responsible portrait synthesis built for real creative workflows
          </h1>
          <p className="text-base text-zinc-400 leading-relaxed">
            PersonaFlow provides a structured web studio, private project vault, and FastAPI GPU gateway inspired by the open-source PersonaLive architecture from GVCLab.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-6 rounded-xl border border-white/10 bg-[#11131C] space-y-2">
            <h2 className="font-display text-lg font-semibold text-white">Engineering Honesty</h2>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Every status indicator reflects live system state. When a CUDA inference server or Stripe billing key is unconfigured, the interface states so explicitly instead of displaying simulated progress or synthetic outputs.
            </p>
          </div>
          <div className="p-6 rounded-xl border border-white/10 bg-[#11131C] space-y-2">
            <h2 className="font-display text-lg font-semibold text-white">Likeness Consent & Safety</h2>
            <p className="text-sm text-zinc-400 leading-relaxed">
              We prohibit non-consensual impersonation and deceptive media generation. Uploads require explicit rights confirmation, are stored per-user, and support immediate permanent deletion.
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-white/10 flex flex-wrap gap-4">
          <Link
            href="/contact"
            className="px-5 py-2.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg"
          >
            Contact Our Team
          </Link>
          <Link
            href="/docs"
            className="px-5 py-2.5 text-xs font-medium border border-white/15 hover:bg-white/5 text-zinc-200 rounded-lg"
          >
            Architecture Docs
          </Link>
        </div>
      </section>
    </PublicShell>
  );
}
