import { headers } from "next/headers";
import { auth } from "@/lib/auth";

export interface AuthenticatedUser {
  uid: string;
  id: string;
  email: string | null;
  email_verified: boolean;
  role: string;
  status: string;
}

export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) return null;
  const user = session.user as typeof session.user & { role?: string; status?: string };
  if (user.status === "suspended") return null;
  return {
    uid: user.id,
    id: user.id,
    email: user.email ?? null,
    email_verified: Boolean(user.emailVerified),
    role: user.role ?? "user",
    status: user.status ?? "active",
  };
}

export async function verifyBearerToken(req: Request): Promise<AuthenticatedUser | null> {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session?.user) return null;
  const user = session.user as typeof session.user & { role?: string; status?: string };
  if (user.status === "suspended") return null;
  return {
    uid: user.id,
    id: user.id,
    email: user.email ?? null,
    email_verified: Boolean(user.emailVerified),
    role: user.role ?? "user",
    status: user.status ?? "active",
  };
}
