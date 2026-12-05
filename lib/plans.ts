import type { PricingPlanRecord } from './types';

export const ADMIN_BOOTSTRAP_EMAIL = 'bitfurytech21@gmail.com';

export const DEFAULT_PRICING_PLANS: PricingPlanRecord[] = [
  {
    id: 'free',
    name: 'Evaluation Trial',
    tagline: 'For testing reference fusion and offline portrait exports.',
    monthlyPriceUsd: 0,
    annualPriceUsd: 0,
    monthlyCredits: 50,
    maxFps: 24,
    liveStreamingEnabled: false,
    maxProjects: 5,
    isActive: true,
  },
  {
    id: 'creator',
    name: 'Creator Studio',
    tagline: 'For directors and independent creators shipping 30 FPS animations.',
    monthlyPriceUsd: 29,
    annualPriceUsd: 290,
    monthlyCredits: 600,
    maxFps: 30,
    liveStreamingEnabled: true,
    maxProjects: 50,
    isActive: true,
  },
  {
    id: 'studio',
    name: 'Production Team',
    tagline: 'For high-throughput studios requiring 60 FPS live streaming.',
    monthlyPriceUsd: 99,
    annualPriceUsd: 990,
    monthlyCredits: 2500,
    maxFps: 60,
    liveStreamingEnabled: true,
    maxProjects: 500,
    isActive: true,
  },
];

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function generateSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'item';
  const random = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${cleanPrefix}_${random}`;
}
