'use client';

import React, { useEffect, useState } from 'react';
import { useAuth } from './auth-provider';

export function SecureMedia({
  storageKey,
  mimeType,
  kind,
  alt,
  className,
}: {
  storageKey: string;
  mimeType: string;
  kind: 'image' | 'video';
  alt: string;
  className?: string;
}) {
  const { authFetch } = useAuth();
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    async function load() {
      setError('');
      setObjectUrl(null);
      try {
        const res = await authFetch(
          `/api/media/${encodeURIComponent(storageKey)}?mime=${encodeURIComponent(mimeType)}`
        );
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const blob = await res.blob();
        createdUrl = URL.createObjectURL(blob);
        if (active) {
          setObjectUrl(createdUrl);
        } else {
          URL.revokeObjectURL(createdUrl);
        }
      } catch {
        if (active) setError('Media unavailable in current container session.');
      }
    }

    if (storageKey) {
      void load();
    }

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [authFetch, storageKey, mimeType]);

  if (error) {
    return (
      <div className="w-full h-full min-h-[160px] flex items-center justify-center bg-[#09090D] border border-white/10 rounded-lg p-4 text-xs text-zinc-500 text-center">
        {error}
      </div>
    );
  }

  if (!objectUrl) {
    return <div className="w-full h-full min-h-[160px] bg-white/5 rounded-lg animate-pulse" />;
  }

  if (kind === 'video') {
    return (
      <video
        src={objectUrl}
        controls
        playsInline
        className={className || 'w-full h-full rounded-lg object-contain bg-black'}
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={objectUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className || 'w-full h-full rounded-lg object-cover'}
    />
  );
}
