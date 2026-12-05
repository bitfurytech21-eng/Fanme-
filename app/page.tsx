'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'motion/react';
import { ArrowRight, ChevronDown, Film, Layers, Radio, ShieldCheck, Upload } from 'lucide-react';
import { PublicShell } from '@/components/public-shell';
import { DEFAULT_PRICING_PLANS } from '@/lib/plans';
import heroStudioImg from '@/src/assets/images/hero_portrait_studio_1796502608548.jpg';
import cinemaImg from '@/src/assets/images/portrait_example_cinema_1796502608710.jpg';
import architectImg from '@/src/assets/images/portrait_example_architect_1796502609703.jpg';
import presenterImg from '@/src/assets/images/portrait_example_presenter_1796502609425.jpg';
import stylizedImg from '@/src/assets/images/portrait_example_stylized_1796502609981.jpg';

const EXAMPLES = [
  {
    title: 'Editorial Close-Up',
    meta: '512x512 · 30 FPS · Reference Fusion',
    image: cinemaImg,
    detail: 'Preserves subtle eyelid dynamics, micro-expressions, and studio rim lighting.',
  },
  {
    title: 'Executive Briefing',
    meta: '768x768 · 24 FPS · Driving Video',
    image: architectImg,
    detail: 'Transfers head rotation and natural speech articulation without identity drift.',
  },
  {
    title: 'Keynote Presenter',
    meta: '512x512 · 30 FPS · Live Stream',
    image: presenterImg,
    detail: 'Low-latency webcam pose driving calibrated for studio broadcasts.',
  },
  {
    title: 'Oil Canvas Portrait',
    meta: '512x512 · 24 FPS · Cross-Domain',
    image: stylizedImg,
    detail: 'Maintains painterly brush texture while animating gaze and jaw motion.',
  },
];

const PIPELINE_STEPS = [
  {
    step: '01. Portrait Ingestion & Consent',
    title: 'Upload Reference Frame',
    description:
      'Validate resolution, aspect framing, and explicit likeness rights confirmation before storing privately in your workspace.',
  },
  {
    step: '02. Reference Feature Fusion',
    title: 'Fuse Identity Latents',
    description:
      'Encode facial geometry, lighting, and texture tensors once through the PersonaLive reference encoder for fast downstream synthesis.',
  },
  {
    step: '03. Driving Motion Transfer',
    title: 'Video or Live Webcam Input',
    description:
      'Extract head pose and expression keyframes from a prerecorded driving clip or live camera feed without retraining.',
  },
  {
    step: '04. Temporal Synthesis & Export',
    title: 'Render & Save to Project',
    description:
      'Stream real-time frames over WebSocket or render offline MP4 sequences queued via Redis workers.',
  },
];

const FAQS = [
  {
    q: 'How does PersonaFlow handle portrait privacy and biometric rights?',
    a: 'Every uploaded reference image and driving video is stored in a user-isolated private directory. Before any upload proceeds, users must affirm ownership or authorized consent, and media can be permanently deleted from both disk and metadata at any time.',
  },
  {
    q: 'Does PersonaFlow simulate AI video outputs if no GPU is connected?',
    a: 'No. If the Python FastAPI PersonaLive GPU inference worker (PERSONALIVE_API_URL) is not connected, the studio explicitly displays an Inference Service Not Configured notice instead of generating fake videos or fake progress bars.',
  },
  {
    q: 'What is Reference Fusion in PersonaLive?',
    a: 'Reference Fusion pre-computes identity attention keys and spatial features from your target portrait image once. Subsequent driving frames only compute incremental motion conditioning, enabling interactive frame rates.',
  },
  {
    q: 'Can I manage paid plans with real billing?',
    a: 'Paid subscriptions connect directly to Stripe Checkout when STRIPE_SECRET_KEY is configured. When Stripe is unconfigured, paid checkout stays disabled rather than simulating transactions.',
  },
];

const HERO_STAGE_MODES = [
  {
    id: 'studio',
    label: 'Studio Feed',
    caption: 'Reference Fusion Workspace',
    detail: 'Single-image identity lock paired with real-time pose conditioning',
    image: heroStudioImg,
  },
  {
    id: 'cinema',
    label: 'Editorial Frame',
    caption: '512x512 · 30 FPS Reference Tensor',
    detail: 'High-fidelity eyelid micro-expression transfer under studio lighting',
    image: cinemaImg,
  },
  {
    id: 'presenter',
    label: 'Live Broadcast',
    caption: 'Low-Latency Webcam Driving',
    detail: 'Incremental pose conditioning calibrated for interactive keynotes',
    image: presenterImg,
  },
  {
    id: 'stylized',
    label: 'Stylized Canvas',
    caption: 'Cross-Domain Motion Transfer',
    detail: 'Maintains artistic texture fidelity while driving gaze and speech',
    image: stylizedImg,
  },
];

export default function HomePage() {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [heroStageIdx, setHeroStageIdx] = useState(0);
  const activeHeroStage = HERO_STAGE_MODES[heroStageIdx] || HERO_STAGE_MODES[0];

  return (
    <PublicShell>
      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-6 pt-14 pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between space-y-8">
            <div className="space-y-5">
              <p className="text-xs font-medium text-indigo-400">
                Portrait Animation · PersonaLive Architecture
              </p>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold leading-[1.08] tracking-tight text-white">
                Bring still portraits to life with real-time motion transfer.
              </h1>
              <p className="text-base text-zinc-400 leading-relaxed max-w-xl">
                Upload a reference portrait, fuse facial identity features on GPU inference, drive expressions from video or webcam feeds, and organize every render inside a private studio workspace.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <Link
                href="/dashboard/studio"
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-4 h-4" />
                Upload & Animate
              </Link>
              <Link
                href="/how-it-works"
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-zinc-300 hover:text-white border border-white/15 hover:bg-white/5 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Explore Architecture
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="pt-6 border-t border-white/10 grid grid-cols-3 gap-6">
              <div>
                <p className="font-mono tabular-nums text-xl font-semibold text-white">24–60 FPS</p>
                <p className="text-xs text-zinc-400 mt-1">Configurable output cadence</p>
              </div>
              <div>
                <p className="font-mono tabular-nums text-xl font-semibold text-white">512 / 768px</p>
                <p className="text-xs text-zinc-400 mt-1">Reference tensor scaling</p>
              </div>
              <div>
                <p className="font-mono tabular-nums text-xl font-semibold text-white">Private</p>
                <p className="text-xs text-zinc-400 mt-1">UID-isolated media vault</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col gap-3">
            <div className="relative h-[360px] lg:h-[440px] rounded-xl overflow-hidden border border-white/10 bg-[#11131C]">
              <motion.div
                key={activeHeroStage.id}
                initial={{ opacity: 0.8, scale: 1.02 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="relative w-full h-full"
              >
                <Image
                  src={activeHeroStage.image}
                  alt={activeHeroStage.caption}
                  fill
                  priority
                  referrerPolicy="no-referrer"
                  className="object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div>
                    <p className="text-xs text-cyan-300 font-medium">{activeHeroStage.caption}</p>
                    <p className="text-sm text-zinc-100 font-medium mt-0.5">
                      {activeHeroStage.detail}
                    </p>
                  </div>
                  <Link
                    href="/dashboard/live"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white/10 hover:bg-white/20 backdrop-blur-md text-white rounded-lg border border-white/15 whitespace-nowrap shrink-0"
                  >
                    <Radio className="w-3.5 h-3.5 text-cyan-400" />
                    Live Studio
                  </Link>
                </div>
              </motion.div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {HERO_STAGE_MODES.map((mode, idx) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setHeroStageIdx(idx)}
                  className={`px-3 py-2 text-left rounded-lg border text-xs transition-colors ${
                    heroStageIdx === idx
                      ? 'border-indigo-500/60 bg-indigo-500/15 text-white'
                      : 'border-white/10 bg-[#11131C] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Animation Examples Grid */}
      <section className="border-t border-white/10 bg-[#0C0E14] py-20 px-6">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2">
              <p className="text-xs font-medium text-indigo-400">Portrait Gallery</p>
              <h2 className="font-display text-3xl font-semibold text-white">
                Built for photorealistic and stylized references
              </h2>
            </div>
            <Link
              href="/examples"
              className="inline-flex items-center gap-1.5 text-sm text-zinc-300 hover:text-white whitespace-nowrap shrink-0"
            >
              View all examples
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {EXAMPLES.map((item) => (
              <article
                key={item.title}
                className="group rounded-xl border border-white/10 bg-[#11131C] overflow-hidden flex flex-col"
              >
                <div className="relative aspect-[3/4] w-full bg-zinc-900 overflow-hidden">
                  <Image
                    src={item.image}
                    alt={item.title}
                    fill
                    referrerPolicy="no-referrer"
                    className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                </div>
                <div className="p-5 space-y-2 flex-1 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <h3 className="font-display text-base font-semibold text-white">{item.title}</h3>
                    <p className="text-xs font-mono text-zinc-400">{item.meta}</p>
                  </div>
                  <p className="text-sm text-zinc-400 leading-relaxed pt-2">{item.detail}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Technology Pipeline */}
      <section className="border-t border-white/10 py-20 px-6">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-medium text-blue-400">Core Pipeline</p>
            <h2 className="font-display text-3xl font-semibold text-white">
              How PersonaLive separates identity from motion
            </h2>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Rather than running expensive full-model diffusion per frame from scratch, PersonaFlow orchestrates reference fusion once and drives motion sequentially across offline queues or live WebSocket streams.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {PIPELINE_STEPS.map((item) => (
              <div
                key={item.step}
                className="p-6 rounded-xl border border-white/10 bg-[#11131C] space-y-3"
              >
                <p className="text-xs font-mono text-indigo-400">{item.step}</p>
                <h3 className="font-display text-lg font-semibold text-white">{item.title}</h3>
                <p className="text-sm text-zinc-400 leading-relaxed">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Capabilities Asymmetric Bento */}
      <section className="border-t border-white/10 bg-[#0C0E14] py-20 px-6">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-medium text-cyan-400">Studio Capabilities</p>
            <h2 className="font-display text-3xl font-semibold text-white">
              Offline video production and live camera driving in one workspace
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 p-8 rounded-xl border border-white/10 bg-[#11131C] flex flex-col justify-between space-y-6">
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-indigo-400">
                  <Radio className="w-4 h-4" />
                  Real-Time Live Portrait Studio
                </div>
                <h3 className="font-display text-2xl font-semibold text-white">
                  Drive portraits directly from your webcam stream
                </h3>
                <p className="text-sm text-zinc-400 leading-relaxed max-w-2xl">
                  Acquire camera permissions cleanly in the browser, fuse your target portrait onto GPU memory, tune FPS targets, and stream frames directly to the FastAPI WebSocket inference service with live latency telemetry.
                </p>
              </div>
              <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
                <p className="text-xs text-zinc-400">
                  Requires connected CUDA PersonaLive FastAPI worker
                </p>
                <Link
                  href="/dashboard/live"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-400 hover:text-indigo-300"
                >
                  Open Live Studio
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            <div className="p-8 rounded-xl border border-white/10 bg-[#11131C] space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-blue-400">
                <Film className="w-4 h-4" />
                Offline Job Queue
              </div>
              <h3 className="font-display text-xl font-semibold text-white">
                Redis-backed batch rendering
              </h3>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Submit driving clips up to 100 MB, monitor live progress, pause or cancel active jobs, and export finished renders straight to your private media library.
              </p>
            </div>

            <div className="p-8 rounded-xl border border-white/10 bg-[#11131C] space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-cyan-400">
                <Layers className="w-4 h-4" />
                Project Isolation
              </div>
              <h3 className="font-display text-xl font-semibold text-white">
                Organized per-project assets
              </h3>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Every reference portrait, fused state, driving video, and exported render stays scoped strictly to your authenticated UID.
              </p>
            </div>

            <div className="lg:col-span-2 p-8 rounded-xl border border-white/10 bg-[#11131C] flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="space-y-2 max-w-xl">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-indigo-400">
                  <ShieldCheck className="w-4 h-4" />
                  Consent & Governance
                </div>
                <h3 className="font-display text-xl font-semibold text-white">
                  Built-in likeness rights checks and abuse reporting
                </h3>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  Magic-byte upload verification, mandatory consent attestation, and an admin moderation console prevent unauthorized impersonation.
                </p>
              </div>
              <Link
                href="/docs"
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-white border border-white/15 hover:bg-white/5 rounded-lg whitespace-nowrap shrink-0"
              >
                Read API & Safety Docs
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing Plans */}
      <section className="border-t border-white/10 py-20 px-6">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
            <div className="space-y-2">
              <p className="text-xs font-medium text-indigo-400">Plans & Credits</p>
              <h2 className="font-display text-3xl font-semibold text-white">
                Transparent usage allocations
              </h2>
            </div>

            <div className="inline-flex items-center p-1 rounded-lg bg-[#11131C] border border-white/10 self-start">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  billingCycle === 'monthly'
                    ? 'bg-indigo-600 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('annual')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  billingCycle === 'annual'
                    ? 'bg-indigo-600 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Annual (Save 17%)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {DEFAULT_PRICING_PLANS.map((plan) => {
              const price = billingCycle === 'annual' ? plan.annualPriceUsd : plan.monthlyPriceUsd;
              return (
                <div
                  key={plan.id}
                  className={`p-7 rounded-xl border flex flex-col justify-between space-y-6 ${
                    plan.id === 'creator'
                      ? 'border-indigo-500/60 bg-[#131624]'
                      : 'border-white/10 bg-[#11131C]'
                  }`}
                >
                  <div className="space-y-4">
                    <div>
                      <h3 className="font-display text-xl font-semibold text-white">{plan.name}</h3>
                      <p className="text-sm text-zinc-400 mt-1">{plan.tagline}</p>
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-mono tabular-nums text-3xl font-semibold text-white">
                        ${price}
                      </span>
                      <span className="text-xs text-zinc-400">
                        /{billingCycle === 'annual' ? 'year' : 'month'}
                      </span>
                    </div>
                    <div className="pt-4 border-t border-white/10 space-y-2.5 text-sm text-zinc-300">
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Credits</span>
                        <span className="font-mono tabular-nums">{plan.monthlyCredits} / mo</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Max Frame Rate</span>
                        <span className="font-mono tabular-nums">{plan.maxFps} FPS</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Project Limit</span>
                        <span className="font-mono tabular-nums">{plan.maxProjects}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Live Webcam Studio</span>
                        <span>{plan.liveStreamingEnabled ? 'Included' : 'Offline only'}</span>
                      </div>
                    </div>
                  </div>

                  <Link
                    href={plan.id === 'free' ? '/register' : '/dashboard/billing'}
                    className={`w-full text-center px-4 py-2.5 text-xs font-medium rounded-lg transition-colors ${
                      plan.id === 'creator'
                        ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                        : 'border border-white/15 hover:bg-white/5 text-zinc-200'
                    }`}
                  >
                    {plan.id === 'free' ? 'Create Free Account' : 'Select in Billing'}
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="border-t border-white/10 bg-[#0C0E14] py-20 px-6">
        <div className="max-w-3xl mx-auto space-y-8">
          <div className="space-y-2">
            <p className="text-xs font-medium text-indigo-400">FAQ</p>
            <h2 className="font-display text-3xl font-semibold text-white">
              Technical & privacy answers
            </h2>
          </div>

          <div className="divide-y divide-white/10 border-y border-white/10">
            {FAQS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={faq.q} className="py-4">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-4 text-left py-1 text-sm font-medium text-white hover:text-indigo-300 transition-colors"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 text-zinc-400 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-2.5 text-sm text-zinc-400 leading-relaxed pr-6">{faq.a}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
