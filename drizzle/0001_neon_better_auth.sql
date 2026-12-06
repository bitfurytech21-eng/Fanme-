CREATE TABLE IF NOT EXISTS "user" (
  "id" text PRIMARY KEY NOT NULL, "name" text NOT NULL, "email" text NOT NULL UNIQUE,
  "email_verified" boolean DEFAULT false NOT NULL, "image" text,
  "role" text DEFAULT 'user' NOT NULL, "status" text DEFAULT 'active' NOT NULL,
  "plan_id" text DEFAULT 'free' NOT NULL, "credits_remaining" integer DEFAULT 50 NOT NULL,
  "credits_total" integer DEFAULT 50 NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL, "updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE TABLE IF NOT EXISTS "session" (
  "id" text PRIMARY KEY NOT NULL, "expires_at" timestamp NOT NULL, "token" text NOT NULL UNIQUE,
  "created_at" timestamp DEFAULT now() NOT NULL, "updated_at" timestamp DEFAULT now() NOT NULL,
  "ip_address" text, "user_agent" text,
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "session_user_id_idx" ON "session" ("user_id");
CREATE TABLE IF NOT EXISTS "account" (
  "id" text PRIMARY KEY NOT NULL, "account_id" text NOT NULL, "provider_id" text NOT NULL,
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "access_token" text, "refresh_token" text, "id_token" text,
  "access_token_expires_at" timestamp, "refresh_token_expires_at" timestamp,
  "scope" text, "password" text, "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "account_user_id_idx" ON "account" ("user_id");
CREATE TABLE IF NOT EXISTS "verification" (
  "id" text PRIMARY KEY NOT NULL, "identifier" text NOT NULL, "value" text NOT NULL,
  "expires_at" timestamp NOT NULL, "created_at" timestamp DEFAULT now(), "updated_at" timestamp DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "verification_identifier_idx" ON "verification" ("identifier");
CREATE TABLE IF NOT EXISTS "subscriptions" (
  "id" text PRIMARY KEY NOT NULL, "owner_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "plan_id" text DEFAULT 'free' NOT NULL, "billing_cycle" text DEFAULT 'monthly' NOT NULL,
  "status" text DEFAULT 'active' NOT NULL, "stripe_customer_id" text, "stripe_subscription_id" text,
  "created_at" timestamp DEFAULT now() NOT NULL, "updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "subscriptions_owner_idx" ON "subscriptions" ("owner_id");
CREATE TABLE IF NOT EXISTS "projects" (
  "id" text PRIMARY KEY NOT NULL, "owner_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "name" text NOT NULL, "description" text DEFAULT '' NOT NULL, "status" text DEFAULT 'draft' NOT NULL,
  "reference_asset_id" text, "reference_fused" boolean DEFAULT false NOT NULL, "driving_asset_id" text,
  "output_asset_id" text, "latest_job_id" text, "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "projects_owner_idx" ON "projects" ("owner_id");
CREATE TABLE IF NOT EXISTS "media_assets" (
  "id" text PRIMARY KEY NOT NULL, "owner_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "project_id" text NOT NULL, "kind" text NOT NULL, "filename" text NOT NULL, "mime_type" text NOT NULL,
  "size_bytes" integer NOT NULL, "consent_confirmed" boolean DEFAULT false NOT NULL,
  "storage_key" text NOT NULL, "created_at" timestamp DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "media_assets_owner_idx" ON "media_assets" ("owner_id");
CREATE TABLE IF NOT EXISTS "animation_jobs" (
  "id" text PRIMARY KEY NOT NULL, "owner_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "project_id" text NOT NULL, "job_type" text NOT NULL, "status" text DEFAULT 'queued' NOT NULL,
  "progress" integer DEFAULT 0 NOT NULL, "credits_used" integer DEFAULT 0 NOT NULL,
  "error_message" text, "created_at" timestamp DEFAULT now() NOT NULL, "updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "animation_jobs_owner_idx" ON "animation_jobs" ("owner_id");
CREATE INDEX IF NOT EXISTS "animation_jobs_updated_idx" ON "animation_jobs" ("updated_at");
CREATE TABLE IF NOT EXISTS "usage_logs" (
  "id" text PRIMARY KEY NOT NULL, "owner_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "job_id" text, "action" text NOT NULL, "credits_delta" integer DEFAULT 0 NOT NULL,
  "details" text DEFAULT '' NOT NULL, "created_at" timestamp DEFAULT now() NOT NULL
);
CREATE TABLE IF NOT EXISTS "pricing_plans" (
  "id" text PRIMARY KEY NOT NULL, "name" text NOT NULL, "tagline" text DEFAULT '' NOT NULL,
  "monthly_price_usd" integer DEFAULT 0 NOT NULL, "annual_price_usd" integer DEFAULT 0 NOT NULL,
  "monthly_credits" integer DEFAULT 50 NOT NULL, "max_fps" integer DEFAULT 24 NOT NULL,
  "live_streaming_enabled" boolean DEFAULT false NOT NULL, "max_projects" integer DEFAULT 3 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL, "updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE TABLE IF NOT EXISTS "platform_settings" (
  "id" text PRIMARY KEY NOT NULL, "maintenance_mode" boolean DEFAULT false NOT NULL,
  "allow_new_registrations" boolean DEFAULT true NOT NULL, "default_trial_credits" integer DEFAULT 50 NOT NULL,
  "max_upload_mb" integer DEFAULT 100 NOT NULL, "retention_days" integer DEFAULT 14 NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE TABLE IF NOT EXISTS "abuse_reports" (
  "id" text PRIMARY KEY NOT NULL, "reporter_uid" text NOT NULL, "target_project_id" text,
  "reason" text NOT NULL, "details" text DEFAULT '' NOT NULL, "status" text DEFAULT 'open' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL, "updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE TABLE IF NOT EXISTS "contact_inquiries" (
  "id" text PRIMARY KEY NOT NULL, "name" text NOT NULL, "email" text NOT NULL,
  "subject" text NOT NULL, "message" text NOT NULL, "created_at" timestamp DEFAULT now() NOT NULL
);
CREATE TABLE IF NOT EXISTS "system_activity" (
  "id" text PRIMARY KEY NOT NULL, "actor_uid" text NOT NULL, "action" text NOT NULL,
  "target_type" text NOT NULL, "target_id" text NOT NULL, "summary" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "fused_at" timestamp;
ALTER TABLE "media_assets" ADD COLUMN IF NOT EXISTS "width" integer;
ALTER TABLE "media_assets" ADD COLUMN IF NOT EXISTS "height" integer;
ALTER TABLE "animation_jobs" ADD COLUMN IF NOT EXISTS "fps" integer;
ALTER TABLE "animation_jobs" ADD COLUMN IF NOT EXISTS "resolution" text;
ALTER TABLE "animation_jobs" ADD COLUMN IF NOT EXISTS "motion_scale" integer;
ALTER TABLE "animation_jobs" ADD COLUMN IF NOT EXISTS "output_asset_id" text;
CREATE TABLE IF NOT EXISTS "calls" (
  "id" text PRIMARY KEY NOT NULL, "caller_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "callee_id" text, "state" text DEFAULT 'ringing' NOT NULL, "offer" jsonb, "answer" jsonb,
  "created_at" timestamp DEFAULT now() NOT NULL, "updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "calls_caller_idx" ON "calls" ("caller_id");
CREATE INDEX IF NOT EXISTS "calls_callee_idx" ON "calls" ("callee_id");
CREATE TABLE IF NOT EXISTS "call_ice_candidates" (
  "id" text PRIMARY KEY NOT NULL, "call_id" text NOT NULL REFERENCES "calls"("id") ON DELETE CASCADE,
  "participant_role" text NOT NULL, "candidate" jsonb NOT NULL, "created_at" timestamp DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "call_ice_candidates_call_idx" ON "call_ice_candidates" ("call_id");
