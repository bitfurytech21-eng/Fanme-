import React from 'react';
import { PublicShell } from '@/components/public-shell';

export default function DocsPage() {
  return (
    <PublicShell>
      <section className="max-w-5xl mx-auto px-6 py-16 space-y-12">
        <div className="space-y-3">
          <p className="text-xs font-medium text-cyan-400">Documentation</p>
          <h1 className="font-display text-4xl font-semibold text-white">
            PersonaLive GPU Worker & API Integration Guide
          </h1>
          <p className="text-base text-zinc-400 leading-relaxed max-w-2xl">
            Deploy the Python FastAPI + PyTorch PersonaLive worker on a CUDA-capable host and connect it to this Next.js control plane via server-side environment secrets.
          </p>
        </div>

        <div className="space-y-8">
          <div className="p-6 rounded-xl border border-white/10 bg-[#11131C] space-y-4">
            <h2 className="font-display text-xl font-semibold text-white">
              01. Service Separation
            </h2>
            <p className="text-sm text-zinc-400 leading-relaxed">
              The repository separates the Next.js web application &amp; API proxy (<code className="font-mono text-zinc-200">/app/api/*</code>) from the standalone Python inference service (<code className="font-mono text-zinc-200">/backend/</code>).
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-lg bg-[#09090D] border border-white/10 space-y-1">
                <p className="font-medium text-white">Next.js App &amp; Gateway</p>
                <p className="text-zinc-400">Verifies Firebase ID tokens, enforces rate limits, stores private user media, and proxies inference requests.</p>
              </div>
              <div className="p-4 rounded-lg bg-[#09090D] border border-white/10 space-y-1">
                <p className="font-medium text-white">FastAPI + PyTorch Engine</p>
                <p className="text-zinc-400">Loads GVCLab PersonaLive weights on CUDA for reference fusion and WebSocket live frame driving.</p>
              </div>
              <div className="p-4 rounded-lg bg-[#09090D] border border-white/10 space-y-1">
                <p className="font-medium text-white">Redis Job Queue</p>
                <p className="text-zinc-400">Processes asynchronous offline MP4 generation tasks with pause/cancel controls and retention cleanup.</p>
              </div>
            </div>
          </div>

          <div className="p-6 rounded-xl border border-white/10 bg-[#11131C] space-y-4">
            <h2 className="font-display text-xl font-semibold text-white">
              02. Required Environment Variables
            </h2>
            <pre className="p-4 rounded-lg bg-[#09090D] border border-white/10 text-xs font-mono text-zinc-300 overflow-x-auto leading-relaxed">
{`PERSONALIVE_API_URL="https://your-gpu-worker.example.com"
PERSONALIVE_API_KEY="shared-bearer-secret"
STRIPE_SECRET_KEY="sk_live_..."
STRIPE_WEBHOOK_SECRET="whsec_..."
MEDIA_STORAGE_DIR="/var/lib/personaflow-media"`}
            </pre>
          </div>

          <div className="p-6 rounded-xl border border-white/10 bg-[#11131C] space-y-4">
            <h2 className="font-display text-xl font-semibold text-white">
              03. Worker REST &amp; WebSocket Endpoints
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-zinc-400">
                  <tr>
                    <th className="py-2.5 pr-4 font-medium">Method &amp; Path</th>
                    <th className="py-2.5 font-medium">Responsibility</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 text-zinc-300 font-mono">
                  <tr>
                    <td className="py-2.5 pr-4">GET /health</td>
                    <td className="py-2.5 font-sans">Reports CUDA GPU availability, VRAM, and weight status.</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4">POST /v1/fuse-reference</td>
                    <td className="py-2.5 font-sans">Encodes reference portrait image into reusable identity latents.</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4">POST /v1/jobs/animate</td>
                    <td className="py-2.5 font-sans">Queues offline driving-video synthesis job via Redis RQ.</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4">POST /v1/live/session</td>
                    <td className="py-2.5 font-sans">Allocates WebSocket live streaming session on GPU worker.</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4">WS /ws/live/{'{session_id}'}</td>
                    <td className="py-2.5 font-sans">Bidirectional webcam frame tensor input and animated frame output.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="p-6 rounded-xl border border-white/10 bg-[#11131C] space-y-2">
            <h2 className="font-display text-xl font-semibold text-white">
              04. Data Retention &amp; Biometric Policy
            </h2>
            <p className="text-sm text-zinc-400 leading-relaxed">
              All uploaded portraits and driving clips require explicit user confirmation of likeness authorization. Media files are served solely through authenticated Bearer routes and permanently deleted from disk when removed by the user or after the configured retention window.
            </p>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
