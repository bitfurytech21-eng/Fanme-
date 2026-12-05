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

  const limit = checkRateLimit(`animate:${user.uid}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Rate limit exceeded. Wait before starting another job.' }, { status: 429 });
  }

  const baseUrl = getPersonaLiveBaseUrl();
  if (!baseUrl) {
    return NextResponse.json(
      {
        code: 'INFERENCE_NOT_CONFIGURED',
        error:
          'PersonaLive GPU inference service is not configured. Connect PERSONALIVE_API_URL in environment secrets to run portrait animation.',
      },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as {
      projectId?: string;
      referenceStorageKey?: string;
      drivingStorageKey?: string;
      fps?: number;
      resolution?: string;
      motionScale?: number;
    };

    const projectId = assertSafeId(String(body.projectId || ''), 'project ID');
    const refKey = assertSafeId(String(body.referenceStorageKey || ''), 'reference storage key');
    const drvKey = assertSafeId(String(body.drivingStorageKey || ''), 'driving storage key');

    const [refBuf, drvBuf] = await Promise.all([
      readUserMediaFile(user.uid, refKey),
      readUserMediaFile(user.uid, drvKey),
    ]);

    const form = new FormData();
    form.append('project_id', projectId);
    form.append('user_id', user.uid);
    form.append('fps', String(Math.min(60, Math.max(12, Number(body.fps || 24)))));
    form.append('resolution', String(body.resolution || '512x512'));
    form.append('motion_scale', String(Math.min(2.0, Math.max(0.2, Number(body.motionScale || 1.0)))));
    form.append('reference_image', new Blob([new Uint8Array(refBuf)]), `${refKey}.jpg`);
    form.append('driving_video', new Blob([new Uint8Array(drvBuf)]), `${drvKey}.mp4`);

    const workerRes = await fetch(`${baseUrl}/v1/jobs/animate`, {
      method: 'POST',
      headers: getPersonaLiveHeaders(),
      body: form,
    });

    const data = await workerRes.json();
    if (!workerRes.ok) {
      return NextResponse.json(
        { error: data?.detail || data?.error || 'Animation job submission failed.' },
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
            : 'Unable to submit animation job to PersonaLive worker.',
      },
      { status: 502 }
    );
  }
}
