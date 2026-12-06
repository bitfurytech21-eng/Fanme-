import { boolean, integer, jsonb, pgTable, real, text, timestamp, index } from "drizzle-orm/pg-core";

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: text("role").notNull().default("user"),
  status: text("status").notNull().default("active"),
  planId: text("plan_id").notNull().default("free"),
  creditsRemaining: integer("credits_remaining").notNull().default(50),
  creditsTotal: integer("credits_total").notNull().default(50),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
}, (t) => [index("session_user_id_idx").on(t.userId)]);

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [index("account_user_id_idx").on(t.userId)]);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [index("verification_identifier_idx").on(t.identifier)]);

export const subscription = pgTable("subscriptions", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  planId: text("plan_id").notNull().default("free"),
  billingCycle: text("billing_cycle").notNull().default("monthly"),
  status: text("status").notNull().default("active"),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [index("subscriptions_owner_idx").on(t.ownerId)]);

export const project = pgTable("projects", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  status: text("status").notNull().default("draft"),
  referenceAssetId: text("reference_asset_id"),
  referenceFused: boolean("reference_fused").notNull().default(false),
  fusedAt: timestamp("fused_at"),
  drivingAssetId: text("driving_asset_id"),
  outputAssetId: text("output_asset_id"),
  latestJobId: text("latest_job_id"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [index("projects_owner_idx").on(t.ownerId)]);

export const mediaAsset = pgTable("media_assets", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  projectId: text("project_id").notNull(),
  kind: text("kind").notNull(),
  filename: text("filename").notNull(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  width: integer("width"),
  height: integer("height"),
  consentConfirmed: boolean("consent_confirmed").notNull().default(false),
  storageKey: text("storage_key").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("media_assets_owner_idx").on(t.ownerId)]);

export const animationJob = pgTable("animation_jobs", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  projectId: text("project_id").notNull(),
  jobType: text("job_type").notNull(),
  status: text("status").notNull().default("queued"),
  progress: integer("progress").notNull().default(0),
  creditsUsed: integer("credits_used").notNull().default(0),
  fps: integer("fps"),
  resolution: text("resolution"),
  motionScale: real("motion_scale"),
  outputAssetId: text("output_asset_id"),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [index("animation_jobs_owner_idx").on(t.ownerId), index("animation_jobs_updated_idx").on(t.updatedAt)]);

export const usageLog = pgTable("usage_logs", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  jobId: text("job_id"),
  action: text("action").notNull(),
  creditsDelta: integer("credits_delta").notNull().default(0),
  details: text("details").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const pricingPlan = pgTable("pricing_plans", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  tagline: text("tagline").notNull().default(""),
  monthlyPriceUsd: integer("monthly_price_usd").notNull().default(0),
  annualPriceUsd: integer("annual_price_usd").notNull().default(0),
  monthlyCredits: integer("monthly_credits").notNull().default(50),
  maxFps: integer("max_fps").notNull().default(24),
  liveStreamingEnabled: boolean("live_streaming_enabled").notNull().default(false),
  maxProjects: integer("max_projects").notNull().default(3),
  isActive: boolean("is_active").notNull().default(true),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const platformSettings = pgTable("platform_settings", {
  id: text("id").primaryKey(),
  maintenanceMode: boolean("maintenance_mode").notNull().default(false),
  allowNewRegistrations: boolean("allow_new_registrations").notNull().default(true),
  defaultTrialCredits: integer("default_trial_credits").notNull().default(50),
  maxUploadMb: integer("max_upload_mb").notNull().default(100),
  retentionDays: integer("retention_days").notNull().default(14),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const abuseReport = pgTable("abuse_reports", {
  id: text("id").primaryKey(),
  reporterUid: text("reporter_uid").notNull(),
  targetProjectId: text("target_project_id"),
  reason: text("reason").notNull(),
  details: text("details").notNull().default(""),
  status: text("status").notNull().default("open"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const contactInquiry = pgTable("contact_inquiries", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  subject: text("subject").notNull(),
  message: text("message").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const systemActivity = pgTable("system_activity", {
  id: text("id").primaryKey(),
  actorUid: text("actor_uid").notNull(),
  action: text("action").notNull(),
  targetType: text("target_type").notNull(),
  targetId: text("target_id").notNull(),
  summary: text("summary").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const call = pgTable("calls", {
  id: text("id").primaryKey(),
  callerId: text("caller_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  calleeId: text("callee_id"),
  state: text("state").notNull().default("ringing"),
  offer: jsonb("offer"),
  answer: jsonb("answer"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [index("calls_caller_idx").on(t.callerId), index("calls_callee_idx").on(t.calleeId)]);

export const callIceCandidate = pgTable("call_ice_candidates", {
  id: text("id").primaryKey(),
  callId: text("call_id").notNull().references(() => call.id, { onDelete: "cascade" }),
  participantRole: text("participant_role").notNull(),
  candidate: jsonb("candidate").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("call_ice_candidates_call_idx").on(t.callId)]);
