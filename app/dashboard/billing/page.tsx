'use client';

import React, { useEffect, useState } from 'react';
import { collection, doc, getDoc, getDocs } from '@/lib/neon-store';
import { AlertCircle, CreditCard, Receipt } from 'lucide-react';
import { db } from '@/lib/neon-store';
import { DEFAULT_PRICING_PLANS } from '@/lib/plans';
import { useAuth } from '@/components/auth-provider';
import { DashboardShell } from '@/components/dashboard-shell';
import type { BillingServiceStatus, PricingPlanRecord } from '@/lib/types';

interface SubscriptionDoc {
  ownerId: string;
  planId: string;
  billingCycle: 'monthly' | 'annual';
  status: 'active' | 'past_due' | 'canceled';
}

export default function BillingPage() {
  const { user, profile, authReady, authFetch } = useAuth();
  const [plans, setPlans] = useState<PricingPlanRecord[]>(DEFAULT_PRICING_PLANS);
  const [subscription, setSubscription] = useState<SubscriptionDoc | null>(null);
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('monthly');
  const [billingStatus, setBillingStatus] = useState<BillingServiceStatus | null>(null);
  const [checkoutError, setCheckoutError] = useState('');
  const [busyPlan, setBusyPlan] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      if (!authReady || !user) return;
      try {
        const [plansSnap, subSnap, statusRes] = await Promise.all([
          getDocs(collection(db, 'plans')),
          getDoc(doc(db, 'subscriptions', user.uid)),
          fetch('/api/billing/status').then((r) => r.json() as Promise<BillingServiceStatus>),
        ]);
        if (!active) return;
        if (!plansSnap.empty) {
          const loaded = plansSnap.docs
            .map((d) => d.data() as PricingPlanRecord)
            .filter((p) => p.isActive)
            .sort((a, b) => a.monthlyPriceUsd - b.monthlyPriceUsd);
          if (loaded.length > 0) setPlans(loaded);
        }
        if (subSnap.exists()) {
          setSubscription(subSnap.data() as SubscriptionDoc);
        }
        setBillingStatus(statusRes);
      } catch (err) {
        console.error('Billing load error:', err);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [authReady, user]);

  async function handleCheckout(planId: string) {
    setCheckoutError('');
    setBusyPlan(planId);
    try {
      const res = await authFetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId, billingCycle: cycle }),
      });
      const data = await res.json();
      if (!res.ok || !data.checkoutUrl) {
        throw new Error(data.error || 'Checkout unavailable.');
      }
      window.location.assign(data.checkoutUrl);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Unable to start checkout.');
    } finally {
      setBusyPlan('');
    }
  }

  const activePlan = plans.find((p) => p.id === (profile?.planId || 'free')) || plans[0];

  return (
    <DashboardShell title="Billing">
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-white">
              Subscription &amp; Billing
            </h1>
            <p className="text-sm text-zinc-400">
              Manage your compute allocation, generation limits, and payment methods.
            </p>
          </div>

          <div className="inline-flex items-center p-1 rounded-lg bg-[#11131C] border border-white/10 self-start">
            <button
              type="button"
              onClick={() => setCycle('monthly')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                cycle === 'monthly' ? 'bg-indigo-600 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setCycle('annual')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                cycle === 'annual' ? 'bg-indigo-600 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Annual
            </button>
          </div>
        </div>

        {/* Subscription Summary */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-5 rounded-xl border border-white/10 bg-[#11131C] space-y-1">
            <p className="text-xs text-zinc-400">Active Subscription</p>
            <p className="text-lg font-semibold text-white">{activePlan.name}</p>
            <p className="text-xs text-zinc-400 capitalize">
              {subscription?.billingCycle || 'monthly'} · {subscription?.status || 'active'}
            </p>
          </div>
          <div className="p-5 rounded-xl border border-white/10 bg-[#11131C] space-y-1">
            <p className="text-xs text-zinc-400">Usage Credit Balance</p>
            <p className="font-mono tabular-nums text-lg font-semibold text-indigo-400">
              {profile?.creditsRemaining ?? 0} / {profile?.creditsTotal ?? 50}
            </p>
            <p className="text-xs text-zinc-400">Monthly quota allocation</p>
          </div>
          <div className="p-5 rounded-xl border border-white/10 bg-[#11131C] space-y-1">
            <p className="text-xs text-zinc-400">Generation Limits</p>
            <p className="font-mono tabular-nums text-lg font-semibold text-white">
              {activePlan.maxFps} FPS · {activePlan.maxProjects} Projects
            </p>
            <p className="text-xs text-zinc-400">
              {activePlan.liveStreamingEnabled ? 'Live streaming enabled' : 'Offline rendering only'}
            </p>
          </div>
        </div>

        {billingStatus && !billingStatus.configured && (
          <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 flex items-start gap-3">
            <CreditCard className="w-4 h-4 text-amber-300 mt-0.5 shrink-0" />
            <div className="space-y-0.5 text-xs">
              <p className="font-medium text-amber-200">Payment Provider: Not Configured</p>
              <p className="text-zinc-300">{billingStatus.message}</p>
            </div>
          </div>
        )}

        {checkoutError && (
          <div className="p-4 rounded-xl border border-red-500/30 bg-red-500/10 flex items-center gap-2 text-xs text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{checkoutError}</span>
          </div>
        )}

        {/* Plan Comparison Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {plans.map((plan) => {
            const isCurrent = (profile?.planId || 'free') === plan.id;
            const price = cycle === 'annual' ? plan.annualPriceUsd : plan.monthlyPriceUsd;
            return (
              <div
                key={plan.id}
                className={`p-6 rounded-xl border flex flex-col justify-between space-y-6 ${
                  isCurrent
                    ? 'border-indigo-500/60 bg-[#131624]'
                    : 'border-white/10 bg-[#11131C]'
                }`}
              >
                <div className="space-y-4">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-white">{plan.name}</h2>
                    <p className="text-xs text-zinc-400 mt-1">{plan.tagline}</p>
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="font-mono tabular-nums text-2xl font-semibold text-white">
                      ${price}
                    </span>
                    <span className="text-xs text-zinc-400">
                      /{cycle === 'annual' ? 'yr' : 'mo'}
                    </span>
                  </div>
                  <div className="space-y-2 pt-3 border-t border-white/10 text-xs text-zinc-300">
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Credits</span>
                      <span className="font-mono tabular-nums">{plan.monthlyCredits}/mo</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Max FPS</span>
                      <span className="font-mono tabular-nums">{plan.maxFps} FPS</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Max Projects</span>
                      <span className="font-mono tabular-nums">{plan.maxProjects}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Live Studio</span>
                      <span>{plan.liveStreamingEnabled ? 'Enabled' : 'Disabled'}</span>
                    </div>
                  </div>
                </div>

                {isCurrent ? (
                  <div className="w-full text-center px-4 py-2 text-xs font-medium text-indigo-300 border border-indigo-500/30 rounded-lg">
                    Current Plan
                  </div>
                ) : plan.id === 'free' ? (
                  <div className="w-full text-center px-4 py-2 text-xs text-zinc-500 border border-white/10 rounded-lg">
                    Base Trial Tier
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!billingStatus?.configured || busyPlan === plan.id}
                    onClick={() => void handleCheckout(plan.id)}
                    className="w-full px-4 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-lg transition-colors"
                  >
                    {busyPlan === plan.id
                      ? 'Connecting Stripe...'
                      : billingStatus?.configured
                      ? `Switch to ${plan.name}`
                      : 'Stripe Not Configured'}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Payment History */}
        <div className="rounded-xl border border-white/10 bg-[#11131C] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/10 flex items-center gap-2">
            <Receipt className="w-4 h-4 text-zinc-400" />
            <h2 className="font-display text-sm font-semibold text-white">Payment History</h2>
          </div>
          <div className="p-8 text-center text-xs text-zinc-400">
            {billingStatus?.configured
              ? 'No invoices recorded for this account yet.'
              : 'Invoices and payment receipts will appear here after Stripe billing is configured and a subscription transaction completes.'}
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
