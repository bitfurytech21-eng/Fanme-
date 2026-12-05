'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Edit3, FolderPlus, Search, Trash2 } from 'lucide-react';
import { db } from '@/lib/firebase';
import { generateSafeId } from '@/lib/plans';
import { OperationType, handleFirestoreError } from '@/lib/firestore-errors';
import { useAuth } from '@/components/auth-provider';
import { DashboardShell } from '@/components/dashboard-shell';
import type { MediaAssetRecord, ProjectRecord } from '@/lib/types';

export default function ProjectsPage() {
  const { user, authReady, authFetch } = useAuth();
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadProjects = useCallback(async () => {
    if (!authReady || !user) return;
    setLoading(true);
    try {
      const snap = await getDocs(
        query(
          collection(db, 'projects'),
          where('ownerId', '==', user.uid),
          limit(50)
        )
      ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'projects'));
      const toMs = (t: unknown) =>
        t && typeof t === 'object' && 'toMillis' in t && typeof (t as { toMillis: () => number }).toMillis === 'function'
          ? (t as { toMillis: () => number }).toMillis()
          : 0;
      setProjects(
        snap.docs
          .map((d) => d.data() as ProjectRecord)
          .sort((a, b) => toMs(b.updatedAt) - toMs(a.updatedAt))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load projects.');
    } finally {
      setLoading(false);
    }
  }, [authReady, user]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) void loadProjects();
    });
    return () => {
      cancelled = true;
    };
  }, [loadProjects]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !user.emailVerified) {
      setError('Verify your email before creating projects.');
      return;
    }
    const name = newName.trim();
    if (!name) return;
    setError('');
    try {
      const id = generateSafeId('proj');
      await setDoc(doc(db, 'projects', id), {
        id,
        ownerId: user.uid,
        name: name.slice(0, 120),
        description: 'Portrait animation project',
        status: 'draft',
        referenceFused: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewName('');
      await loadProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create project.');
    }
  }

  async function handleRename(projectId: string) {
    if (!editingName.trim()) return;
    setError('');
    try {
      await updateDoc(doc(db, 'projects', projectId), {
        name: editingName.trim().slice(0, 120),
        updatedAt: serverTimestamp(),
      });
      setEditingId(null);
      await loadProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rename project.');
    }
  }

  async function handleDelete(projectId: string) {
    if (!user) return;
    setError('');
    try {
      const assetsSnap = await getDocs(
        query(
          collection(db, 'media_assets'),
          where('ownerId', '==', user.uid),
          limit(50)
        )
      );
      for (const d of assetsSnap.docs) {
        const asset = d.data() as MediaAssetRecord;
        if (asset.projectId !== projectId) continue;
        await authFetch(`/api/media/${encodeURIComponent(asset.storageKey)}`, {
          method: 'DELETE',
        });
        await deleteDoc(doc(db, 'media_assets', asset.id));
      }
      await deleteDoc(doc(db, 'projects', projectId));
      await loadProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete project.');
    }
  }

  const filtered = projects.filter((p) => {
    const matchesSearch = p.name.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <DashboardShell title="My Projects">
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-white">My Projects</h1>
            <p className="text-sm text-zinc-400">
              Manage your portrait animation projects, fused states, and exports.
            </p>
          </div>

          <form onSubmit={handleCreate} className="flex items-center gap-2">
            <input
              type="text"
              placeholder="New project title..."
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="px-3.5 py-2 text-xs rounded-lg bg-[#11131C] border border-white/10 text-white w-52"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg whitespace-nowrap"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              Create Project
            </button>
          </form>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
            {error}
          </div>
        )}

        {/* Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative max-w-xs w-full">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search projects..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-[#11131C] border border-white/10 text-white"
            />
          </div>

          <div className="inline-flex items-center p-1 rounded-lg bg-[#11131C] border border-white/10">
            {['all', 'draft', 'reference_fused', 'processing', 'completed'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs rounded-md capitalize transition-colors ${
                  statusFilter === st
                    ? 'bg-indigo-600 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {st.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="rounded-xl border border-white/10 bg-[#11131C] overflow-hidden">
          {loading ? (
            <div className="p-6 space-y-3">
              <div className="h-10 bg-white/5 rounded animate-pulse" />
              <div className="h-10 bg-white/5 rounded animate-pulse" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-zinc-400">
              No projects match your current filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-zinc-400">
                  <tr>
                    <th className="py-3 px-4 font-medium">Project Name</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium">Reference Fusion</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {filtered.map((proj) => (
                    <tr key={proj.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4 text-sm text-white">
                        {editingId === proj.id ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={editingName}
                              onChange={(e) => setEditingName(e.target.value)}
                              className="px-2.5 py-1 text-xs rounded bg-[#09090D] border border-white/15 text-white"
                            />
                            <button
                              type="button"
                              onClick={() => void handleRename(proj.id)}
                              className="px-2.5 py-1 text-xs bg-indigo-600 text-white rounded"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          proj.name
                        )}
                      </td>
                      <td className="py-3 px-4 text-zinc-300 capitalize">
                        {proj.status.replace('_', ' ')}
                      </td>
                      <td className="py-3 px-4 text-zinc-300">
                        {proj.referenceFused ? 'Fused' : 'Not Fused'}
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        <Link
                          href={`/dashboard/studio?projectId=${encodeURIComponent(proj.id)}`}
                          className="inline-flex px-3 py-1.5 bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 rounded-md"
                        >
                          Open Studio
                        </Link>
                        <button
                          type="button"
                          aria-label={`Rename ${proj.name}`}
                          onClick={() => {
                            setEditingId(proj.id);
                            setEditingName(proj.name);
                          }}
                          className="p-1.5 text-zinc-400 hover:text-white"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${proj.name}`}
                          onClick={() => void handleDelete(proj.id)}
                          className="p-1.5 text-red-400 hover:text-red-300"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
