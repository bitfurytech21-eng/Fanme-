import { NextResponse } from "next/server";
import { and, asc, desc, eq, or, getTableColumns } from "drizzle-orm";
import { verifyBearerToken } from "@/lib/auth-server";
import {
  db, user, project, mediaAsset, animationJob, usageLog, pricingPlan, subscription,
  platformSettings, abuseReport, systemActivity, contactInquiry, call, callIceCandidate,
} from "@/lib/db";

export const runtime = "nodejs";

const TABLES: Record<string, any> = {
  users: user, projects: project, media_assets: mediaAsset, jobs: animationJob,
  usage_logs: usageLog, plans: pricingPlan, subscriptions: subscription,
  platform_settings: platformSettings, abuse_reports: abuseReport,
  system_activity: systemActivity, contact_inquiries: contactInquiry, calls: call,
};
const OWNER_SCOPED = new Set(["projects", "media_assets", "jobs", "usage_logs", "subscriptions"]);
const ADMIN_ONLY = new Set(["users", "platform_settings", "system_activity", "contact_inquiries"]);

function parsePath(path: unknown) {
  if (!Array.isArray(path) || !path.every((part) => typeof part === "string") || path.length < 1 || path.length > 4) {
    throw new Error("Invalid data path.");
  }
  const parts = path as string[];
  if (parts[0] === "calls" && parts.length === 3 && ["callerCandidates", "calleeCandidates"].includes(parts[2])) {
    return { collection: "call_candidates", id: parts[1], role: parts[2] === "callerCandidates" ? "caller" : "callee", isCollection: true };
  }
  if (parts[0] === "calls" && parts.length === 4 && ["callerCandidates", "calleeCandidates"].includes(parts[2])) {
    return { collection: "call_candidates", id: parts[1], role: parts[2] === "callerCandidates" ? "caller" : "callee", recordId: parts[3], isCollection: false };
  }
  const name = parts[0];
  if (!TABLES[name]) throw new Error("Unsupported data collection.");
  return { collection: name, id: parts[1], isCollection: parts.length === 1 };
}

function isAdminUser(current: { role: string; email_verified: boolean }) {
  return current.role === "admin" && current.email_verified;
}
function assertCallAccess(record: any, uid: string, allowUnassigned = false) {
  if (!record || (record.callerId !== uid && record.calleeId !== uid && !(allowUnassigned && !record.calleeId && record.state === "ringing"))) {
    throw new Error("Call not found or access denied.");
  }
}
function normalizeDates(data: Record<string, any>) {
  const output = { ...data };
  for (const key of ["createdAt", "updatedAt", "fusedAt"]) {
    if (typeof output[key] === "string") output[key] = new Date(output[key]);
  }
  return output;
}
function serializeRow(name: string, row: any) {
  if (name === "users") return { ...row, uid: row.id, displayName: row.name };
  if (name === "call_candidates") return { ...(row.candidate as object), id: row.id };
  return row;
}
async function getCallRecord(id: string) {
  const rows = await db.select().from(call).where(eq(call.id, id)).limit(1);
  return rows[0];
}

export async function POST(req: Request) {
  const current = await verifyBearerToken(req);
  if (!current) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  try {
    const body = await req.json();
    const parsed = parsePath(body.path);
    const { collection: name, id, role, recordId } = parsed;
    const admin = isAdminUser(current);
    const operation = String(body.op || "");

    if (name === "call_candidates") {
      const callRecord = await getCallRecord(id!);
      assertCallAccess(callRecord, current.uid);
      if (operation === "list") {
        const rows = await db.select().from(callIceCandidate).where(and(eq(callIceCandidate.callId, id!), eq(callIceCandidate.participantRole, role!))).orderBy(asc(callIceCandidate.createdAt));
        return NextResponse.json({ rows: rows.map((row) => serializeRow(name, row)) });
      }
      if (operation === "set") {
        const participantRole = role!;
        if ((participantRole === "caller" && callRecord?.callerId !== current.uid) ||
            (participantRole === "callee" && callRecord?.calleeId !== current.uid)) {
          return NextResponse.json({ error: "Only a call participant can publish ICE candidates." }, { status: 403 });
        }
        const data = body.data && typeof body.data === "object" ? body.data : {};
        const candidateData = { ...data };
        delete candidateData.id;
        await db.insert(callIceCandidate).values({
          id: recordId || crypto.randomUUID(), callId: id!, participantRole,
          candidate: candidateData, createdAt: new Date(),
        });
        return NextResponse.json({ success: true });
      }
      return NextResponse.json({ error: "Unsupported call candidate operation." }, { status: 400 });
    }

    const table = TABLES[name];
    if (ADMIN_ONLY.has(name) && !admin) {
      return NextResponse.json({ error: "Administrator privileges required." }, { status: 403 });
    }

    if (operation === "list") {
      if (name === "abuse_reports" && !admin) return NextResponse.json({ error: "Administrator privileges required." }, { status: 403 });
      const conditions: any[] = [];
      if (OWNER_SCOPED.has(name)) conditions.push(eq(table.ownerId, current.uid));
      if (name === "calls") conditions.push(or(eq(call.callerId, current.uid), eq(call.calleeId, current.uid)));
      for (const constraint of body.constraints || []) {
        if (constraint.kind === "where" && constraint.op === "==" && typeof constraint.field === "string") {
          const column = (getTableColumns(table) as Record<string, any>)[constraint.field];
          if (column) conditions.push(eq(column as any, constraint.value));
        }
      }
      let statement: any = db.select().from(table);
      if (conditions.length) statement = statement.where(and(...conditions));
      const sort = (body.constraints || []).find((item: any) => item.kind === "orderBy");
      if (sort && (getTableColumns(table) as Record<string, any>)[sort.field]) {
        const col = (getTableColumns(table) as Record<string, any>)[sort.field];
        statement = statement.orderBy(sort.direction === "desc" ? desc(col) : asc(col));
      }
      const count = (body.constraints || []).find((item: any) => item.kind === "limit")?.count;
      statement = statement.limit(Math.min(100, Math.max(1, Number(count) || 50)));
      const rows = await statement;
      return NextResponse.json({ rows: rows.map((row: any) => serializeRow(name, row)) });
    }

    if (!id) return NextResponse.json({ error: "A document ID is required." }, { status: 400 });

    if (operation === "get") {
      if (name === "abuse_reports" && !admin) return NextResponse.json({ error: "Administrator privileges required." }, { status: 403 });
      const rows = await db.select().from(table).where(eq(table.id, id)).limit(1);
      const row = rows[0];
      if (OWNER_SCOPED.has(name) && row?.ownerId !== current.uid) return NextResponse.json({ row: null });
      if (name === "calls") assertCallAccess(row, current.uid, true);
      if (name === "users" && !admin) return NextResponse.json({ error: "Administrator privileges required." }, { status: 403 });
      return NextResponse.json({ row: row ? serializeRow(name, row) : null });
    }

    if (operation === "set") {
      const existingRows = await db.select().from(table).where(eq(table.id, id)).limit(1);
      const existing = existingRows[0];
      if (OWNER_SCOPED.has(name) && existing && existing.ownerId !== current.uid) {
        return NextResponse.json({ error: "Access denied." }, { status: 403 });
      }
      if (name === "calls" && existing) {
        return NextResponse.json({ error: "Call invitation ID already exists." }, { status: 409 });
      }
      if (name === "abuse_reports" && existing && existing.reporterUid !== current.uid && !admin) {
        return NextResponse.json({ error: "Access denied." }, { status: 403 });
      }
      const input = normalizeDates(body.data && typeof body.data === "object" ? body.data : {});
      const columns = getTableColumns(table);
      const values: Record<string, any> = {};
      for (const [key, value] of Object.entries(input)) if (columns[key]) values[key] = value;
      values.id = id;
      if (OWNER_SCOPED.has(name)) values.ownerId = current.uid;
      if (name === "calls") {
        if (values.callerId !== current.uid) return NextResponse.json({ error: "Invalid call owner." }, { status: 403 });
      }
      if (name === "abuse_reports") values.reporterUid = current.uid;
      if (name === "users") return NextResponse.json({ error: "User records are managed by Better Auth." }, { status: 403 });
      if (["plans", "platform_settings", "system_activity"].includes(name) && !admin) return NextResponse.json({ error: "Administrator privileges required." }, { status: 403 });
      await db.insert(table).values(values).onConflictDoUpdate({ target: table.id, set: Object.fromEntries(Object.entries(values).filter(([key]) => key !== "id")) });
      return NextResponse.json({ success: true });
    }

    if (operation === "update") {
      const rows = await db.select().from(table).where(eq(table.id, id)).limit(1);
      const existing = rows[0];
      if (!existing) return NextResponse.json({ error: "Record not found." }, { status: 404 });
      if (OWNER_SCOPED.has(name) && existing.ownerId !== current.uid) return NextResponse.json({ error: "Access denied." }, { status: 403 });
      if (name === "calls") {
        const isClaimingInvite = !existing.calleeId && existing.state === "ringing" && body.data?.calleeId === current.uid;
        assertCallAccess(existing, current.uid, isClaimingInvite);
        if (body.data?.calleeId && body.data.calleeId !== current.uid) return NextResponse.json({ error: "Invalid call participant." }, { status: 403 });
      }
      if (["users", "abuse_reports", "plans", "platform_settings", "system_activity", "contact_inquiries"].includes(name) && !admin) return NextResponse.json({ error: "Administrator privileges required." }, { status: 403 });
      const columns = getTableColumns(table);
      const patch: Record<string, any> = normalizeDates(body.data && typeof body.data === "object" ? body.data : {});
      for (const key of Object.keys(patch)) if (!columns[key] || ["id", "ownerId", "callerId", "reporterUid"].includes(key)) delete patch[key];
      if (name === "calls" && existing.calleeId && existing.calleeId !== current.uid && patch.calleeId) delete patch.calleeId;
      await db.update(table).set(patch).where(eq(table.id, id));
      return NextResponse.json({ success: true });
    }

    if (operation === "delete") {
      const rows = await db.select().from(table).where(eq(table.id, id)).limit(1);
      const existing = rows[0];
      if (!existing) return NextResponse.json({ success: true });
      if (OWNER_SCOPED.has(name) && existing.ownerId !== current.uid) return NextResponse.json({ error: "Access denied." }, { status: 403 });
      if (name === "calls") assertCallAccess(existing, current.uid);
      if (name === "users" || ADMIN_ONLY.has(name) || (name === "abuse_reports" && !admin)) return NextResponse.json({ error: "Operation not permitted." }, { status: 403 });
      await db.delete(table).where(eq(table.id, id));
      return NextResponse.json({ success: true });
    }
    return NextResponse.json({ error: "Unsupported data operation." }, { status: 400 });
  } catch (error) {
    console.error("Neon data API error:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to access Neon data." }, { status: 400 });
  }
}
