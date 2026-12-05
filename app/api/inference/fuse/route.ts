import { NextResponse } from 'next/server';
import { verifyBearerToken } from '@/lib/firebase-admin';
import { checkRateLimit } from '@/lib/rate-limit';
import { getPersonaLiveBaseUrl, getPersonaLiveHeaders } from '@/lib/inference-client';
import { assertSafeId, readUserMediaFile } from '@/lib/storage';

export async function POST(req: Request) {
  const user = await verifyBearerToken(req);
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (!user.email_verified) {
    return NextResponse.json({ error: 'Email verification required.' }, { status: 403 });
  }

  const limit = checkRateLimit(`fuse:${user.uid}`, 15, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Rate limit exceeded. Wait before retrying.' }, { status: 429 });
  }

  const baseUrl = getPersonaLiveBaseUrl();
  if (!baseUrl) {
    return NextResponse.json(
      {
        code: 'INFERENCE_NOT_CONFIGURED',
        error:
          'PersonaLive GPU inference service is not configured. Connect PERSONALIVE_API_URL in environment secrets to perform reference fusion.',
      },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as {
      projectId?: string;
      storageKey?: string;
      mimeType?: string;
      filename?: string;
    };

    const projectId = assertSafeId(String(body.projectId || ''), 'project ID');
    const storageKey = assertSafeId(String(body.storageKey || ''), 'storage key');
    const imageBytes = await readUserMediaFile(user.uid, storageKey);

    const form = new FormData();
    form.append('project_id', projectId);
    form.append('user_id', user.uid);
    form.append(
      'reference_image',
      new Blob([new Uint8Array(imageBytes)], { type: body.mimeType || 'image/jpeg' }),
      body.filename || `${storageKey}.jpg`
    );

    const workerRes = await fetch(`${baseUrl}/v1/fuse-reference`, {
      method: 'POST',
      headers: getPersonaLiveHeaders(),
      body: form,
    });

    const data = await workerRes.json();
    if (!workerRes.ok) {
      return NextResponse.json(
        { error: data?.detail || data?.error || 'PersonaLive reference fusion failed.' },
        { status: workerRes.status }
      );
    }

    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Unable to contact PersonaLive reference fusion worker.',
      },
      { status: 502 }
    );
  }
}
