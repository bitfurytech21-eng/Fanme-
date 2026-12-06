import { NextResponse } from 'next/server';
import { verifyBearerToken } from '@/lib/auth-server';
import { getDirectorySizeBytes } from '@/lib/storage';

export async function GET(req: Request) {
  const user = await verifyBearerToken(req);
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const url = new URL(req.url);
  const scope = url.searchParams.get('scope');

  try {
    if (scope === 'global') {
      if (!user.email_verified || user.role !== 'admin') {
        return NextResponse.json({ error: 'Administrator privileges required.' }, { status: 403 });
      }
      const globalUsage = await getDirectorySizeBytes();
      return NextResponse.json(globalUsage);
    }

    const userUsage = await getDirectorySizeBytes(user.uid);
    return NextResponse.json(userUsage);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to compute storage usage.' },
      { status: 500 }
    );
  }
}
