import fs from 'node:fs/promises';
import path from 'node:path';

const DEFAULT_STORAGE_DIR = '/tmp/personaflow-media';

export function getStorageRoot(): string {
  return path.resolve(process.env.MEDIA_STORAGE_DIR?.trim() || DEFAULT_STORAGE_DIR);
}

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export function assertSafeId(value: string, label: string): string {
  if (!SAFE_ID_REGEX.test(value)) {
    throw new Error(`Invalid ${label} format.`);
  }
  return value;
}

export function resolveUserFilePath(uid: string, storageKey: string): string {
  const safeUid = assertSafeId(uid, 'user ID');
  const safeKey = assertSafeId(storageKey, 'storage key');
  const root = getStorageRoot();
  const userDir = path.resolve(root, safeUid);
  if (!userDir.startsWith(root + path.sep)) {
    throw new Error('Invalid storage path boundary.');
  }
  const target = path.resolve(userDir, safeKey);
  if (!target.startsWith(userDir + path.sep)) {
    throw new Error('Invalid file path boundary.');
  }
  return target;
}

export function validateMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;

  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mimeType === 'video/mp4' || mimeType === 'video/quicktime') {
    return buffer.subarray(4, 8).toString('ascii') === 'ftyp';
  }
  if (mimeType === 'video/webm') {
    return (
      buffer[0] === 0x1a &&
      buffer[1] === 0x45 &&
      buffer[2] === 0xdf &&
      buffer[3] === 0xa3
    );
  }
  return false;
}

export async function writeUserMediaFile(
  uid: string,
  storageKey: string,
  buffer: Buffer
): Promise<string> {
  const filePath = resolveUserFilePath(uid, storageKey);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, buffer);
  return filePath;
}

export async function readUserMediaFile(
  uid: string,
  storageKey: string
): Promise<Buffer> {
  const filePath = resolveUserFilePath(uid, storageKey);
  return fs.readFile(filePath);
}

export async function deleteUserMediaFile(
  uid: string,
  storageKey: string
): Promise<void> {
  const filePath = resolveUserFilePath(uid, storageKey);
  try {
    await fs.unlink(filePath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }
  }
}

export async function getDirectorySizeBytes(targetUid?: string): Promise<{ totalBytes: number; fileCount: number }> {
  const root = getStorageRoot();
  const base = targetUid ? path.resolve(root, assertSafeId(targetUid, 'user ID')) : root;
  if (targetUid && !base.startsWith(root + path.sep)) {
    throw new Error('Invalid storage directory boundary.');
  }

  let totalBytes = 0;
  let fileCount = 0;

  async function walk(dir: string) {
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return;
      throw err;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
      } else if (entry.isFile()) {
        const stat = await fs.stat(full);
        totalBytes += stat.size;
        fileCount += 1;
      }
    }
  }

  await walk(base);
  return { totalBytes, fileCount };
}
