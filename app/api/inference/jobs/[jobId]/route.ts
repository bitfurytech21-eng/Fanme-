import { NextResponse } from 'next/server';
import { verifyBearerToken } from '@/lib/firebase-admin';
import { getPersonaLiveBaseUrl, getPersonaLiveHeaders } from '@/lib/inference-client';
import { assertSafeId, writeUserMediaFile } from '@/lib/storage';
import { generateSafeId } from '@/lib/plans';

export async function GET(
  req: Request,
  context: { params: Promise<{ jobId: string }> }
) {
  const user = await verifyBearerToken(req);
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const baseUrl = getPersonaLiveBaseUrl();
  if (!baseUrl) {
    return NextResponse.json(
      {
        code: 'INFERENCE_NOT_CONFIGURED',
        error: 'PersonaLive GPU inference service is not configured.',
      },
      { status: 503 }
    );
  }

  try {
    const { jobId } = await context.params;
    const safeJobId = assertSafeId(jobId, 'job ID');
    const workerRes = await fetch(`${baseUrl}/v1/jobs/${encodeURIComponent(safeJobId)}`, {
      headers: getPersonaLiveHeaders(),
      cache: 'no-store',
    });
    const data = (await workerRes.json()) as {
      job_id?: string;
      status?: string;
      progress?: number;
      error?: string;
      output_url?: string;
      user_id?: string;
      output_asset?: {
        assetId: string;
        storageKey: string;
        filename: string;
        mimeType: string;
        sizeBytes: number;
      };
    };

    // Never expose another user's job metadata or output, even if a job ID is guessed.
    if (workerRes.ok && data.user_id !== user.uid) {
      return NextResponse.json({ error: "Job not found." }, { status: 404 });
    }

    // If worker completed and provides an output download path, pull bytes into private user vault
    const url = new URL(req.url);
    const shouldSyncOutput = url.searchParams.get('syncOutput') === 'true';
    if (workerRes.ok && data.status === 'finished' && shouldSyncOutput) {
      const outputRes = await fetch(
        `${baseUrl}/v1/jobs/${encodeURIComponent(safeJobId)}/output`,
        { headers: getPersonaLiveHeaders(), cache: 'no-store' }
      );
      if (outputRes.ok) {
        const buf = Buffer.from(await outputRes.arrayBuffer());
        const assetId = generateSafeId('asset');
        const storageKey = `${assetId}_generated_video`;
        await writeUserMediaFile(user.uid, storageKey, buf);
        data.output_asset = {
          assetId,
          storageKey,
          filename: `personaflow_${safeJobId}.mp4`,
          mimeType: 'video/mp4',
          sizeBytes: buf.length,
        };
      }
    }

    return NextResponse.json(data, { status: workerRes.status });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unable to query job status.' },
      { status: 502 }
    );
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ jobId: string }> }
) {
  const user = await verifyBearerToken(req);
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const baseUrl = getPersonaLiveBaseUrl();
  if (!baseUrl) {
    return NextResponse.json(
      {
        code: 'INFERENCE_NOT_CONFIGURED',
        error: 'PersonaLive GPU inference service is not configured.',
      },
      { status: 503 }
    );
  }

  try {
    const { jobId } = await context.params;
    const safeJobId = assertSafeId(jobId, 'job ID');
    const body = (await req.json()) as { action?: string };
    const action = body.action;
    if (action !== 'pause' && action !== 'resume' && action !== 'cancel') {
      return NextResponse.json({ error: 'Unsupported job control action.' }, { status: 400 });
    }

    const workerRes = await fetch(`${baseUrl}/v1/jobs/${encodeURIComponent(safeJobId)}/control`, {
      method: 'POST',
      headers: {
        ...getPersonaLiveHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ action, user_id: user.uid }),
    });
    const data = await workerRes.json();
    return NextResponse.json(data, { status: workerRes.status });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unable to control job.' },
      { status: 502 }
    );
  }
}
