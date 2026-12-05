'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { Download, Search, Trash2 } from 'lucide-react';
import { db } from '@/lib/firebase';
import { formatBytes } from '@/lib/plans';
import { OperationType, handleFirestoreError } from '@/lib/firestore-errors';
import { useAuth } from '@/components/auth-provider';
import { DashboardShell } from '@/components/dashboard-shell';
import { SecureMedia } from '@/components/secure-media';
import type { MediaAssetRecord } from '@/lib/types';

export default function MediaLibraryPage() {
  const { user, authReady, authFetch } = useAuth();
  const [assets, setAssets] = useState<MediaAssetRecord[]>([]);
  const [storageUsage, setStorageUsage] = useState<{ totalBytes: number; fileCount: number } | null>(null);
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | 'reference_image' | 'driving_video' | 'generated_video'>('all');
  const [loading, setLoading] = useState(true);

  const loadLibrary = useCallback(async () => {
    if (!authReady || !user) return;
    setLoading(true);
    try {
      const [snap, usageRes] = await Promise.all([
        getDocs(
          query(
            collection(db, 'media_assets'),
            where('ownerId', '==', user.uid),
            limit(60)
          )
        ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'media_assets')),
        authFetch('/api/media/usage').then((r) => r.json()),
      ]);
      const toMs = (t: unknown) =>
        t && typeof t === 'object' && 'toMillis' in t && typeof (t as { toMillis: () => number }).toMillis === 'function'
          ? (t as { toMillis: () => number }).toMillis()
          : 0;
      setAssets(
        snap.docs
          .map((d) => d.data() as MediaAssetRecord)
          .sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt))
      );
      setStorageUsage(usageRes);
    } catch (err) {
      console.error('Library load failed:', err);
    } finally {
      setLoading(false);
    }
  }, [authReady, user, authFetch]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) void loadLibrary();
    });
    return () => {
      cancelled = true;
    };
  }, [loadLibrary]);

  async function handleDownload(asset: MediaAssetRecord) {
    const res = await authFetch(
      `/api/media/${encodeURIComponent(asset.storageKey)}?mime=${encodeURIComponent(asset.mimeType)}`
    );
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = asset.filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleDelete(asset: MediaAssetRecord) {
    await authFetch(`/api/media/${encodeURIComponent(asset.storageKey)}`, {
      method: 'DELETE',
    });
    await deleteDoc(doc(db, 'media_assets', asset.id));
    await loadLibrary();
  }

  const filtered = assets.filter((a) => {
    const matchesSearch = a.filename.toLowerCase().includes(search.toLowerCase());
    const matchesKind = kindFilter === 'all' || a.kind === kindFilter;
    return matchesSearch && matchesKind;
  });

  return (
    <DashboardShell title="Media Library">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-white">Media Library</h1>
            <p className="text-sm text-zinc-400">
              Private user media vault with secure deletion and authenticated playback.
            </p>
          </div>
          {storageUsage && (
            <div className="text-xs font-mono text-zinc-300">
              Vault Usage: {formatBytes(storageUsage.totalBytes)} · {storageUsage.fileCount} files
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative max-w-xs w-full">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search filename..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-[#11131C] border border-white/10 text-white"
            />
          </div>

          <div className="inline-flex items-center p-1 rounded-lg bg-[#11131C] border border-white/10">
            {[
              { id: 'all', label: 'All' },
              { id: 'reference_image', label: 'Portraits' },
              { id: 'driving_video', label: 'Driving' },
              { id: 'generated_video', label: 'Outputs' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setKindFilter(tab.id as typeof kindFilter)}
                className={`px-3 py-1.5 text-xs rounded-md transition-colors ${
                  kindFilter === tab.id
                    ? 'bg-indigo-600 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            <div className="h-64 rounded-xl bg-white/5 animate-pulse" />
            <div className="h-64 rounded-xl bg-white/5 animate-pulse" />
            <div className="h-64 rounded-xl bg-white/5 animate-pulse" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 rounded-xl border border-white/10 bg-[#11131C] text-center text-sm text-zinc-400">
            No media files stored yet. Upload a portrait or driving clip in Animation Studio.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((asset) => (
              <div
                key={asset.id}
                className="rounded-xl border border-white/10 bg-[#11131C] overflow-hidden flex flex-col justify-between"
              >
                <div className="aspect-video w-full bg-black">
                  <SecureMedia
                    storageKey={asset.storageKey}
                    mimeType={asset.mimeType}
                    kind={asset.kind === 'reference_image' ? 'image' : 'video'}
                    alt={asset.filename}
                  />
                </div>
                <div className="p-4 space-y-3">
                  <div>
                    <p className="text-sm font-medium text-white truncate">{asset.filename}</p>
                    <p className="text-xs font-mono text-zinc-400 mt-0.5">
                      {asset.kind.replace('_', ' ')} · {formatBytes(asset.sizeBytes)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => void handleDownload(asset)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-white/15 hover:bg-white/5 text-zinc-200 rounded-lg"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${asset.filename}`}
                      onClick={() => void handleDelete(asset)}
                      className="px-3 py-1.5 text-xs font-medium text-red-400 border border-red-500/20 hover:bg-red-500/10 rounded-lg"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
