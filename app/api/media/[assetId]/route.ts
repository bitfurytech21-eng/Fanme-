import { NextResponse } from 'next/server';
import { verifyBearerToken } from '@/lib/firebase-admin';
import { deleteUserMediaFile, readUserMediaFile } from '@/lib/storage';

export async function GET(
  req: Request,
  context: { params: Promise<{ assetId: string }> }
) {
  const user = await verifyBearerToken(req);
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  try {
    const { assetId: storageKey } = await context.params;
    const url = new URL(req.url);
    const mimeType = url.searchParams.get('mime') || 'application/octet-stream';
    const fileBuffer = await readUserMediaFile(user.uid, storageKey);

    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        'Content-Type': mimeType,
        'Cache-Control': 'private, max-age=300',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return NextResponse.json({ error: 'Media asset not found.' }, { status: 404 });
    }
    return NextResponse.json(
      { error: 'Unable to retrieve media asset.' },
      { status: 400 }
    );
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ assetId: string }> }
) {
  const user = await verifyBearerToken(req);
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  try {
    const { assetId: storageKey } = await context.params;
    await deleteUserMediaFile(user.uid, storageKey);
    return NextResponse.json({ deleted: true, storageKey });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to delete media asset.' },
      { status: 400 }
    );
  }
}
