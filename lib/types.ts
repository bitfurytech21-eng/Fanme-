export type UserRole = 'user' | 'admin';
export type UserStatus = 'active' | 'suspended';
export type PlanId = 'free' | 'creator' | 'studio';
export type BillingCycle = 'monthly' | 'annual';
export type ProjectStatus = 'draft' | 'reference_fused' | 'processing' | 'completed' | 'failed';
export type MediaKind = 'reference_image' | 'driving_video' | 'generated_video';
export type JobType = 'fuse_reference' | 'offline_animate' | 'live_session';
export type JobStatus = 'queued' | 'processing' | 'paused' | 'completed' | 'failed' | 'cancelled';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: UserStatus;
  planId: PlanId;
  creditsRemaining: number;
  creditsTotal: number;
  emailVerified: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProjectRecord {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  status: ProjectStatus;
  referenceAssetId?: string;
  referenceFused: boolean;
  fusedAt?: unknown;
  drivingAssetId?: string;
  outputAssetId?: string;
  latestJobId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MediaAssetRecord {
  id: string;
  ownerId: string;
  projectId: string;
  kind: MediaKind;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  consentConfirmed: boolean;
  storageKey: string;
  createdAt?: unknown;
}

export interface AnimationJobRecord {
  id: string;
  ownerId: string;
  projectId: string;
  jobType: JobType;
  status: JobStatus;
  progress: number;
  fps?: number;
  resolution?: string;
  motionScale?: number;
  errorMessage?: string;
  creditsUsed: number;
  outputAssetId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UsageLogRecord {
  id: string;
  ownerId: string;
  jobId?: string;
  action: string;
  creditsDelta: number;
  details: string;
  createdAt?: unknown;
}

export interface PricingPlanRecord {
  id: PlanId;
  name: string;
  tagline: string;
  monthlyPriceUsd: number;
  annualPriceUsd: number;
  monthlyCredits: number;
  maxFps: number;
  liveStreamingEnabled: boolean;
  maxProjects: number;
  isActive: boolean;
  updatedAt?: unknown;
}

export interface PlatformSettingsRecord {
  id: string;
  maintenanceMode: boolean;
  allowNewRegistrations: boolean;
  defaultTrialCredits: number;
  maxUploadMb: number;
  retentionDays: number;
  updatedAt?: unknown;
}

export interface AbuseReportRecord {
  id: string;
  reporterUid: string;
  targetProjectId?: string;
  reason: string;
  details: string;
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InferenceServiceStatus {
  configured: boolean;
  reachable: boolean;
  engine: string;
  gpuAvailable: boolean;
  device?: 'cpu' | 'cuda';
  ready?: boolean;
  weightsLoaded?: boolean;
  gpuName?: string;
  vramTotalGb?: number;
  liveStreamingSupported: boolean;
  latencyMs?: number;
  message: string;
}

export interface BillingServiceStatus {
  configured: boolean;
  provider: 'stripe';
  message: string;
}
