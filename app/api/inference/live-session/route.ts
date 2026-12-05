import { NextResponse } from 'next/server';
import { verifyBearerToken } from '@/lib/firebase-admin';
import { checkRateLimit } from '@/lib/rate-limit';
import { getPersonaLiveBaseUrl, getPersonaLiveHeaders } from '@/lib/inference-client';
import { assertSafeId } from '@/lib/storage';

export async function POST(req: Request) {
  const user = await verifyBearerToken(req);
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (!user.email_verified) {
    return NextResponse.json({ error: 'Email verification required.' }, { status: 403 });
  }

  const limit = checkRateLimit(`live:${user.uid}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Live session rate limit exceeded.' }, { status: 429 });
  }

  const baseUrl = getPersonaLiveBaseUrl();
  if (!baseUrl) {
    return NextResponse.json(
      {
        code: 'INFERENCE_NOT_CONFIGURED',
        error:
          'Live Portrait streaming requires a connected PersonaLive GPU worker (PERSONALIVE_API_URL).',
      },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as {
      projectId?: string;
      referenceStorageKey?: string;
      targetFps?: number;
      action?: 'start' | 'stop';
      sessionId?: string;
    };

    const projectId = assertSafeId(String(body.projectId || ''), 'project ID');
    const workerRes = await fetch(`${baseUrl}/v1/live/session`, {
      method: 'POST',
      headers: {
        ...getPersonaLiveHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        user_id: user.uid,
        project_id: projectId,
        reference_key: body.referenceStorageKey,
        target_fps: Math.min(60, Math.max(15, Number(body.targetFps || 30))),
        action: body.action === 'stop' ? 'stop' : 'start',
        session_id: body.sessionId,
      }),
    });

    const data = (await workerRes.json()) as {
      session_id?: string;
      status?: string;
      ws_path?: string;
      ws_url?: string;
      target_fps?: number;
      error?: string;
    };
    if (workerRes.ok && data.ws_path && !data.ws_url) {
      const wsBase = baseUrl.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');
      data.ws_url = `${wsBase}${data.ws_path}`;
    }
    return NextResponse.json(data, { status: workerRes.status });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'Unable to initialize live streaming session.',
      },
      { status: 502 }
    );
  }
}
