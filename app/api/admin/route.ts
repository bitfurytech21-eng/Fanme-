import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { verifyBearerToken } from "@/lib/auth-server";
import { db, user, animationJob, pricingPlan, abuseReport, contactInquiry, systemActivity, platformSettings } from "@/lib/db";
import { DEFAULT_PRICING_PLANS } from "@/lib/plans";

export const runtime = "nodejs";

async function adminUser(req: Request) {
  const current = await verifyBearerToken(req);
  if (!current) return { error: NextResponse.json({ error: "Authentication required." }, { status: 401 }) };
  if (!current.email_verified || current.role !== "admin") {
    return { error: NextResponse.json({ error: "Administrator privileges required." }, { status: 403 }) };
  }
  return { current };
}

export async function GET(req: Request) {
  const access = await adminUser(req);
  if (access.error) return access.error;
  try {
    const [users, jobs, plans, reports, inquiries, activities, settings] = await Promise.all([
      db.select().from(user).orderBy(desc(user.createdAt)).limit(50),
      db.select().from(animationJob).orderBy(desc(animationJob.updatedAt)).limit(50),
      db.select().from(pricingPlan),
      db.select().from(abuseReport).orderBy(desc(abuseReport.createdAt)).limit(30),
      db.select().from(contactInquiry).orderBy(desc(contactInquiry.createdAt)).limit(30),
      db.select().from(systemActivity).orderBy(desc(systemActivity.createdAt)).limit(30),
      db.select().from(platformSettings).where(eq(platformSettings.id, "global")).limit(1),
    ]);
    return NextResponse.json({
      users: users.map((u) => ({ ...u, uid: u.id, displayName: u.name })),
      jobs,
      plans: plans.length ? plans : DEFAULT_PRICING_PLANS,
      reports,
      inquiries,
      activities,
      settings: settings[0] ?? {
        id: "global", maintenanceMode: false, allowNewRegistrations: true,
        defaultTrialCredits: 50, maxUploadMb: 100, retentionDays: 14,
      },
    });
  } catch (error) {
    console.error("Admin data load failed:", error);
    return NextResponse.json({ error: "Unable to load administrator data." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const access = await adminUser(req);
  if (access.error) return access.error;
  const actor = access.current;
  try {
    const body = await req.json();
    const now = new Date();
    const log = async (action: string, targetType: string, targetId: string, summary: string) => {
      await db.insert(systemActivity).values({
        id: crypto.randomUUID(), actorUid: actor.uid, action, targetType, targetId, summary, createdAt: now,
      });
    };

    switch (body.action) {
      case "logActivity":
        await log(String(body.event || "admin_action"), String(body.targetType || "platform"), String(body.targetId || "global"), String(body.summary || "Administrator action"));
        break;
      case "updateUserStatus": {
        const status = body.status === "suspended" ? "suspended" : "active";
        await db.update(user).set({ status, updatedAt: now }).where(eq(user.id, String(body.userId)));
        await log("user_status_changed", "user", String(body.userId), `Set account status to ${status}`);
        break;
      }
      case "adjustCredits": {
        const targetId = String(body.userId);
        const delta = Math.max(-100000, Math.min(100000, Number(body.delta) || 0));
        const target = await db.select().from(user).where(eq(user.id, targetId)).limit(1);
        if (!target[0]) return NextResponse.json({ error: "User not found." }, { status: 404 });
        const next = Math.max(0, target[0].creditsRemaining + delta);
        await db.update(user).set({ creditsRemaining: next, creditsTotal: Math.max(target[0].creditsTotal, next), updatedAt: now }).where(eq(user.id, targetId));
        await log("credits_adjusted", "user", targetId, `Adjusted credits to ${next}`);
        break;
      }
      case "savePlans":
        for (const plan of body.plans ?? []) {
          await db.insert(pricingPlan).values({
            id: String(plan.id), name: String(plan.name), tagline: String(plan.tagline || ""),
            monthlyPriceUsd: Math.round(Number(plan.monthlyPriceUsd) || 0),
            annualPriceUsd: Math.round(Number(plan.annualPriceUsd) || 0),
            monthlyCredits: Math.round(Number(plan.monthlyCredits) || 0),
            maxFps: Math.round(Number(plan.maxFps) || 0),
            liveStreamingEnabled: Boolean(plan.liveStreamingEnabled),
            maxProjects: Math.round(Number(plan.maxProjects) || 0),
            isActive: plan.isActive !== false, updatedAt: now,
          }).onConflictDoUpdate({
            target: pricingPlan.id,
            set: {
              name: String(plan.name), tagline: String(plan.tagline || ""),
              monthlyPriceUsd: Math.round(Number(plan.monthlyPriceUsd) || 0),
              annualPriceUsd: Math.round(Number(plan.annualPriceUsd) || 0),
              monthlyCredits: Math.round(Number(plan.monthlyCredits) || 0),
              maxFps: Math.round(Number(plan.maxFps) || 0),
              liveStreamingEnabled: Boolean(plan.liveStreamingEnabled),
              maxProjects: Math.round(Number(plan.maxProjects) || 0),
              isActive: plan.isActive !== false, updatedAt: now,
            },
          });
        }
        await log("plans_updated", "plans", "all", "Updated pricing plans catalog");
        break;
      case "updateReportStatus": {
        const status = ["open", "reviewing", "resolved", "dismissed"].includes(body.status) ? body.status : "open";
        await db.update(abuseReport).set({ status, updatedAt: now }).where(eq(abuseReport.id, String(body.reportId)));
        await log("report_reviewed", "abuse_report", String(body.reportId), `Marked report as ${status}`);
        break;
      }
      case "saveSettings":
        await db.insert(platformSettings).values({
          id: "global", maintenanceMode: Boolean(body.settings?.maintenanceMode),
          allowNewRegistrations: body.settings?.allowNewRegistrations !== false,
          defaultTrialCredits: Math.max(0, Number(body.settings?.defaultTrialCredits) || 50),
          maxUploadMb: Math.max(1, Number(body.settings?.maxUploadMb) || 100),
          retentionDays: Math.max(1, Number(body.settings?.retentionDays) || 14), updatedAt: now,
        }).onConflictDoUpdate({
          target: platformSettings.id,
          set: {
            maintenanceMode: Boolean(body.settings?.maintenanceMode),
            allowNewRegistrations: body.settings?.allowNewRegistrations !== false,
            defaultTrialCredits: Math.max(0, Number(body.settings?.defaultTrialCredits) || 50),
            maxUploadMb: Math.max(1, Number(body.settings?.maxUploadMb) || 100),
            retentionDays: Math.max(1, Number(body.settings?.retentionDays) || 14), updatedAt: now,
          },
        });
        await log("settings_updated", "platform_settings", "global", "Updated global platform settings");
        break;
      default:
        return NextResponse.json({ error: "Unsupported administrator action." }, { status: 400 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Admin action failed:", error);
    return NextResponse.json({ error: "Administrator action failed." }, { status: 500 });
  }
}
