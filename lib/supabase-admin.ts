import { createClient } from '@supabase/supabase-js';

export interface AuthenticatedUser {
  uid: string;
  id: string;
  email: string | null;
  email_verified: boolean;
}

let adminClient: ReturnType<typeof createClient> | undefined;

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase server authentication is not configured.');
  if (!adminClient) {
    adminClient = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return adminClient;
}

/** Verify a Supabase access token against Supabase Auth; never trust decoded JWT claims alone. */
export async function verifyBearerToken(req: Request): Promise<AuthenticatedUser | null> {
  const header = req.headers.get('authorization');
  if (!header?.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  try {
    const { data, error } = await getAdminClient().auth.getUser(token);
    if (error || !data.user) return null;
    return {
      uid: data.user.id,
      id: data.user.id,
      email: data.user.email ?? null,
      email_verified: Boolean(data.user.email_confirmed_at),
    };
  } catch {
    return null;
  }
}
