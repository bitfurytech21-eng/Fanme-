'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { DEFAULT_PRICING_PLANS } from '@/lib/plans';
import type { PricingPlanRecord } from '@/lib/types';
import { PublicShell } from '@/components/public-shell';

export default function PricingPage() {
  const [plans, setPlans] = useState<PricingPlanRecord[]>(DEFAULT_PRICING_PLANS);
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('monthly');

  useEffect(() => {
    let active = true;
    async function loadPlans() {
      try {
        const snap = await getDocs(collection(db, 'plans'));
        if (!snap.empty && active) {
          const loaded = snap.docs
            .map((d) => d.data() as PricingPlanRecord)
            .filter((p) => p.isActive)
            .sort((a, b) => a.monthlyPriceUsd - b.monthlyPriceUsd);
          if (loaded.length > 0) setPlans(loaded);
        }
      } catch {
        // Fallback cleanly to default plan catalog
      }
    }
    void loadPlans();
    return () => {
      active = false;
    };
  }, []);

  return (
    <PublicShell>
      <section className="max-w-7xl mx-auto px-6 py-16 space-y-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <p className="text-xs font-medium text-indigo-400">Subscriptions & Credits</p>
            <h1 className="font-display text-4xl font-semibold text-white">
              Flexible compute plans for individual creators and studios
            </h1>
            <p className="text-base text-zinc-400">
              Start with an Evaluation Trial allocation and upgrade when your Stripe billing configuration is active.
            </p>
          </div>

          <div className="inline-flex items-center p-1 rounded-lg bg-[#11131C] border border-white/10 self-start">
            <button
              type="button"
              onClick={() => setCycle('monthly')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                cycle === 'monthly' ? 'bg-indigo-600 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setCycle('annual')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                cycle === 'annual' ? 'bg-indigo-600 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Annual
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {plans.map((plan) => {
            const price = cycle === 'annual' ? plan.annualPriceUsd : plan.monthlyPriceUsd;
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
                    <h2 className="font-display text-xl font-semibold text-white">{plan.name}</h2>
                    <p className="text-sm text-zinc-400 mt-1">{plan.tagline}</p>
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-mono tabular-nums text-3xl font-semibold text-white">
                      ${price}
                    </span>
                    <span className="text-xs text-zinc-400">
                      /{cycle === 'annual' ? 'year' : 'month'}
                    </span>
                  </div>
                  <div className="pt-4 border-t border-white/10 space-y-2.5 text-sm">
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Monthly Credits</span>
                      <span className="font-mono tabular-nums text-zinc-100">{plan.monthlyCredits}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Maximum FPS</span>
                      <span className="font-mono tabular-nums text-zinc-100">{plan.maxFps} FPS</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Project Limit</span>
                      <span className="font-mono tabular-nums text-zinc-100">{plan.maxProjects}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Live Streaming</span>
                      <span className="text-zinc-100">
                        {plan.liveStreamingEnabled ? 'Enabled' : 'Offline only'}
                      </span>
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
                  {plan.id === 'free' ? 'Start Free Trial' : 'Manage in Billing'}
                </Link>
              </div>
            );
          })}
        </div>
      </section>
    </PublicShell>
  );
}
