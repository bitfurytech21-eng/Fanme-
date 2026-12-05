import { NextResponse } from 'next/server';
import { verifyBearerToken } from '@/lib/firebase-admin';
import { checkRateLimit } from '@/lib/rate-limit';
import { assertSafeId, validateMagicBytes, writeUserMediaFile } from '@/lib/storage';
import { generateSafeId } from '@/lib/plans';

const IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const VIDEO_MIME_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

export async function POST(req: Request) {
  const user = await verifyBearerToken(req);
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (!user.email_verified) {
    return NextResponse.json(
      { error: 'Verify your email address before uploading media.' },
      { status: 403 }
    );
  }

  const limitResult = checkRateLimit(`upload:${user.uid}`, 30, 60_000);
  if (!limitResult.allowed) {
    return NextResponse.json(
      { error: 'Upload rate limit exceeded. Please wait a minute and try again.' },
      { status: 429 }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get('file');
    const kind = String(formData.get('kind') || '');
    const projectId = String(formData.get('projectId') || '');
    const consentConfirmed = String(formData.get('consentConfirmed') || '') === 'true';

    if (!consentConfirmed) {
      return NextResponse.json(
        { error: 'You must confirm likeness rights and non-deceptive use consent before uploading.' },
        { status: 400 }
      );
    }

    assertSafeId(projectId, 'project ID');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Missing media file.' }, { status: 400 });
    }

    if (kind !== 'reference_image' && kind !== 'driving_video') {
      return NextResponse.json({ error: 'Unsupported media kind.' }, { status: 400 });
    }

    const mimeType = file.type.toLowerCase();
    if (kind === 'reference_image' && !IMAGE_MIME_TYPES.has(mimeType)) {
      return NextResponse.json(
        { error: 'Reference portrait must be JPEG, PNG, or WebP.' },
        { status: 400 }
      );
    }
    if (kind === 'driving_video' && !VIDEO_MIME_TYPES.has(mimeType)) {
      return NextResponse.json(
        { error: 'Driving video must be MP4, WebM, or MOV.' },
        { status: 400 }
      );
    }

    const maxBytes = kind === 'reference_image' ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
    if (file.size <= 0 || file.size > maxBytes) {
      return NextResponse.json(
        { error: `File size exceeds maximum limit (${Math.round(maxBytes / (1024 * 1024))} MB).` },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (!validateMagicBytes(buffer, mimeType)) {
      return NextResponse.json(
        { error: 'File signature does not match declared media format.' },
        { status: 400 }
      );
    }

    const assetId = generateSafeId('asset');
    const storageKey = `${assetId}_${kind}`;
    await writeUserMediaFile(user.uid, storageKey, buffer);

    const safeFilename = file.name.replace(/[^\w.\-() ]+/g, '_').slice(0, 180) || `${storageKey}`;

    return NextResponse.json({
      assetId,
      storageKey,
      projectId,
      kind,
      filename: safeFilename,
      mimeType,
      sizeBytes: file.size,
      consentConfirmed: true,
    });
  } catch (error) {
    console.error('Media upload failed:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to store media upload.' },
      { status: 500 }
    );
  }
}
