'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Download,
  Film,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { db } from '@/lib/firebase';
import { generateSafeId, formatBytes } from '@/lib/plans';
import { OperationType, handleFirestoreError } from '@/lib/firestore-errors';
import { useAuth } from '@/components/auth-provider';
import { DashboardShell } from '@/components/dashboard-shell';
import { SecureMedia } from '@/components/secure-media';
import type {
  AnimationJobRecord,
  InferenceServiceStatus,
  MediaAssetRecord,
  ProjectRecord,
} from '@/lib/types';

function StudioContent() {
  const searchParams = useSearchParams();
  const initialProjectId = searchParams.get('projectId') || '';
  const { user, authReady, authFetch } = useAuth();

  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(initialProjectId);
  const [assets, setAssets] = useState<MediaAssetRecord[]>([]);
  const [activeJob, setActiveJob] = useState<AnimationJobRecord | null>(null);
  const [inferenceStatus, setInferenceStatus] = useState<InferenceServiceStatus | null>(null);

  const [newProjectName, setNewProjectName] = useState('');
  const [renameValue, setRenameValue] = useState('');
  const [consentChecked, setConsentChecked] = useState(false);

  const [fps, setFps] = useState(24);
  const [resolution, setResolution] = useState('512x512');
  const [motionScale, setMotionScale] = useState(1.0);

  const [busyAction, setBusyAction] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const selectedProject = projects.find((p) => p.id === selectedProjectId) || null;
  const referenceAsset = assets.find((a) => a.id === selectedProject?.referenceAssetId) || null;
  const drivingAsset = assets.find((a) => a.id === selectedProject?.drivingAssetId) || null;
  const outputAsset = assets.find((a) => a.id === selectedProject?.outputAssetId) || null;

  const loadStudioData = useCallback(async () => {
    if (!authReady || !user) return;
    try {
      const [projSnap, assetsSnap, statusRes] = await Promise.all([
        getDocs(
          query(
            collection(db, 'projects'),
            where('ownerId', '==', user.uid),
            limit(50)
          )
        ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'projects')),
        getDocs(
          query(
            collection(db, 'media_assets'),
            where('ownerId', '==', user.uid),
            limit(50)
          )
        ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'media_assets')),
        fetch('/api/inference/status').then((r) => r.json() as Promise<InferenceServiceStatus>),
      ]);

      const toMs = (t: unknown) =>
        t &&
        typeof t === 'object' &&
        'toMillis' in t &&
        typeof (t as { toMillis: () => number }).toMillis === 'function'
          ? (t as { toMillis: () => number }).toMillis()
          : 0;
      const projList = projSnap.docs
        .map((d) => d.data() as ProjectRecord)
        .sort((a, b) => toMs(b.updatedAt) - toMs(a.updatedAt));
      setProjects(projList);
      setAssets(assetsSnap.docs.map((d) => d.data() as MediaAssetRecord));
      setInferenceStatus(statusRes);

      if (projList.length > 0) {
        const target = projList.find((p) => p.id === selectedProjectId) || projList[0];
        setSelectedProjectId(target.id);
        setRenameValue(target.name);
        if (target.latestJobId) {
          const jobSnap = await getDoc(doc(db, 'jobs', target.latestJobId));
          if (jobSnap.exists()) {
            setActiveJob(jobSnap.data() as AnimationJobRecord);
          }
        } else {
          setActiveJob(null);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load studio workspace.');
    }
  }, [authReady, user, selectedProjectId]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) void loadStudioData();
    });
    return () => {
      cancelled = true;
    };
  }, [loadStudioData]);

  // Poll real worker job status when a job is queued or processing
  useEffect(() => {
    if (!activeJob || !user || !selectedProject) return;
    if (activeJob.status !== 'queued' && activeJob.status !== 'processing') return;

    const timer = setInterval(async () => {
      try {
        const res = await authFetch(
          `/api/inference/jobs/${encodeURIComponent(activeJob.id)}?syncOutput=true`
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          status?: string;
          progress?: number;
          error?: string;
          output_asset?: {
            assetId: string;
            storageKey: string;
            filename: string;
            mimeType: string;
            sizeBytes: number;
          };
        };

        const workerStatus = data.status;
        if (workerStatus === 'finished' && data.output_asset) {
          const out = data.output_asset;
          await setDoc(doc(db, 'media_assets', out.assetId), {
            id: out.assetId,
            ownerId: user.uid,
            projectId: selectedProject.id,
            kind: 'generated_video',
            filename: out.filename,
            mimeType: out.mimeType,
            sizeBytes: out.sizeBytes,
            consentConfirmed: true,
            storageKey: out.storageKey,
            createdAt: serverTimestamp(),
          });
          await updateDoc(doc(db, 'jobs', activeJob.id), {
            status: 'completed',
            progress: 100,
            outputAssetId: out.assetId,
            updatedAt: serverTimestamp(),
          });
          await updateDoc(doc(db, 'projects', selectedProject.id), {
            outputAssetId: out.assetId,
            status: 'completed',
            updatedAt: serverTimestamp(),
          });
          setActiveJob((prev) =>
            prev ? { ...prev, status: 'completed', progress: 100, outputAssetId: out.assetId } : null
          );
          setSuccessMsg('Portrait animation completed and saved to your project.');
          await loadStudioData();
        } else if (workerStatus === 'failed') {
          const errText = data.error || 'Inference worker job failed.';
          await updateDoc(doc(db, 'jobs', activeJob.id), {
            status: 'failed',
            errorMessage: errText.slice(0, 500),
            updatedAt: serverTimestamp(),
          });
          await updateDoc(doc(db, 'projects', selectedProject.id), {
            status: 'failed',
            updatedAt: serverTimestamp(),
          });
          setActiveJob((prev) =>
            prev ? { ...prev, status: 'failed', errorMessage: errText } : null
          );
        } else if (typeof data.progress === 'number') {
          setActiveJob((prev) =>
            prev ? { ...prev, status: 'processing', progress: data.progress || prev.progress } : null
          );
        }
      } catch {
        // Retain current polling state on transient network glitch
      }
    }, 3000);

    return () => clearInterval(timer);
  }, [activeJob, user, selectedProject, authFetch, loadStudioData]);

  async function handleCreateProject(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !user.emailVerified) {
      setErrorMsg('Verify your email before creating projects.');
      return;
    }
    const name = newProjectName.trim() || `Portrait Project ${projects.length + 1}`;
    setBusyAction('create_project');
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const id = generateSafeId('proj');
      const newProj: ProjectRecord = {
        id,
        ownerId: user.uid,
        name: name.slice(0, 120),
        description: 'Portrait animation workspace',
        status: 'draft',
        referenceFused: false,
      };
      await setDoc(doc(db, 'projects', id), {
        ...newProj,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewProjectName('');
      setSelectedProjectId(id);
      setRenameValue(newProj.name);
      setActiveJob(null);
      setSuccessMsg(`Project "${newProj.name}" created.`);
      await loadStudioData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create project.');
    } finally {
      setBusyAction('');
    }
  }

  async function handleRenameProject() {
    if (!selectedProject || !renameValue.trim()) return;
    setBusyAction('rename');
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await updateDoc(doc(db, 'projects', selectedProject.id), {
        name: renameValue.trim().slice(0, 120),
        updatedAt: serverTimestamp(),
      });
      setSuccessMsg('Project renamed.');
      await loadStudioData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to rename project.');
    } finally {
      setBusyAction('');
    }
  }

  async function handleDeleteProject() {
    if (!selectedProject) return;
    setBusyAction('delete_project');
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const relatedAssets = assets.filter((a) => a.projectId === selectedProject.id);
      for (const item of relatedAssets) {
        await authFetch(`/api/media/${encodeURIComponent(item.storageKey)}`, {
          method: 'DELETE',
        });
        await deleteDoc(doc(db, 'media_assets', item.id));
      }
      await deleteDoc(doc(db, 'projects', selectedProject.id));
      setSelectedProjectId('');
      setActiveJob(null);
      setSuccessMsg(`Project "${selectedProject.name}" and its media files were permanently deleted.`);
      await loadStudioData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete project.');
    } finally {
      setBusyAction('');
    }
  }

  async function readImageDimensions(file: File): Promise<{ width: number; height: number }> {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new window.Image();
      img.onload = () => {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        URL.revokeObjectURL(url);
        resolve({ width: w, height: h });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Invalid image file.'));
      };
      img.src = url;
    });
  }

  async function handleUploadMedia(file: File, kind: 'reference_image' | 'driving_video') {
    if (!user || !selectedProject) {
      setErrorMsg('Create or select a project first.');
      return;
    }
    if (!user.emailVerified) {
      setErrorMsg('Verify your email address before uploading media.');
      return;
    }
    if (!consentChecked) {
      setErrorMsg(
        'Confirm likeness rights and non-deceptive use consent before uploading media.'
      );
      return;
    }

    setErrorMsg('');
    setSuccessMsg('');
    setBusyAction(`upload_${kind}`);

    try {
      let width = 0;
      let height = 0;
      if (kind === 'reference_image') {
        if (file.size > 10 * 1024 * 1024) {
          throw new Error('Reference portrait image must be 10 MB or smaller.');
        }
        const dims = await readImageDimensions(file);
        width = dims.width;
        height = dims.height;
        if (width < 256 || height < 256) {
          throw new Error('Portrait resolution must be at least 256x256 pixels.');
        }
      } else if (file.size > 100 * 1024 * 1024) {
        throw new Error('Driving video must be 100 MB or smaller.');
      }

      const form = new FormData();
      form.append('file', file);
      form.append('kind', kind);
      form.append('projectId', selectedProject.id);
      form.append('consentConfirmed', 'true');

      const res = await authFetch('/api/media/upload', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Upload failed.');
      }

      const assetDoc: MediaAssetRecord = {
        id: data.assetId,
        ownerId: user.uid,
        projectId: selectedProject.id,
        kind,
        filename: data.filename,
        mimeType: data.mimeType,
        sizeBytes: data.sizeBytes,
        width,
        height,
        consentConfirmed: true,
        storageKey: data.storageKey,
      };

      await setDoc(doc(db, 'media_assets', assetDoc.id), {
        ...assetDoc,
        createdAt: serverTimestamp(),
      });

      const updateFields =
        kind === 'reference_image'
          ? {
              referenceAssetId: assetDoc.id,
              referenceFused: false,
              status: 'draft',
              updatedAt: serverTimestamp(),
            }
          : {
              drivingAssetId: assetDoc.id,
              updatedAt: serverTimestamp(),
            };

      await updateDoc(doc(db, 'projects', selectedProject.id), updateFields);
      setSuccessMsg(
        kind === 'reference_image'
          ? `Reference portrait "${data.filename}" uploaded.`
          : `Driving video "${data.filename}" uploaded.`
      );
      await loadStudioData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Media upload error.');
    } finally {
      setBusyAction('');
    }
  }

  async function handleRemoveAsset(asset: MediaAssetRecord) {
    if (!selectedProject) return;
    setBusyAction(`remove_${asset.id}`);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await authFetch(`/api/media/${encodeURIComponent(asset.storageKey)}`, {
        method: 'DELETE',
      });
      await deleteDoc(doc(db, 'media_assets', asset.id));
      if (asset.kind === 'reference_image') {
        await updateDoc(doc(db, 'projects', selectedProject.id), {
          referenceAssetId: '',
          referenceFused: false,
          status: 'draft',
          updatedAt: serverTimestamp(),
        });
      } else if (asset.kind === 'driving_video') {
        await updateDoc(doc(db, 'projects', selectedProject.id), {
          drivingAssetId: '',
          updatedAt: serverTimestamp(),
        });
      }
      setSuccessMsg(`Removed "${asset.filename}" from project.`);
      await loadStudioData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to remove asset.');
    } finally {
      setBusyAction('');
    }
  }

  async function handleFuseReference() {
    if (!selectedProject || !referenceAsset) {
      setErrorMsg('Upload a reference portrait before fusing.');
      return;
    }
    setBusyAction('fuse');
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await authFetch('/api/inference/fuse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: selectedProject.id,
          storageKey: referenceAsset.storageKey,
          mimeType: referenceAsset.mimeType,
          filename: referenceAsset.filename,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Reference fusion unavailable.');
      }

      await updateDoc(doc(db, 'projects', selectedProject.id), {
        referenceFused: true,
        fusedAt: serverTimestamp(),
        status: 'reference_fused',
        updatedAt: serverTimestamp(),
      });
      setSuccessMsg('Reference portrait successfully fused on PersonaLive GPU worker.');
      await loadStudioData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Reference fusion failed.');
    } finally {
      setBusyAction('');
    }
  }

  async function handleStartAnimation() {
    if (!user || !selectedProject || !referenceAsset || !drivingAsset) {
      setErrorMsg('Upload both a reference portrait and a driving video first.');
      return;
    }
    setBusyAction('animate');
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await authFetch('/api/inference/animate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: selectedProject.id,
          referenceStorageKey: referenceAsset.storageKey,
          drivingStorageKey: drivingAsset.storageKey,
          fps,
          resolution,
          motionScale,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to start animation job.');
      }

      const jobId = String(data.job_id || generateSafeId('job'));
      const newJob: AnimationJobRecord = {
        id: jobId,
        ownerId: user.uid,
        projectId: selectedProject.id,
        jobType: 'offline_animate',
        status: 'queued',
        progress: 0,
        fps,
        resolution,
        motionScale,
        creditsUsed: 5,
      };
      await setDoc(doc(db, 'jobs', jobId), {
        ...newJob,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'projects', selectedProject.id), {
        latestJobId: jobId,
        status: 'processing',
        updatedAt: serverTimestamp(),
      });
      setActiveJob(newJob);
      setSuccessMsg(`Animation job ${jobId} queued on PersonaLive worker.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to start animation.');
    } finally {
      setBusyAction('');
    }
  }

  async function handleJobControl(action: 'pause' | 'resume' | 'cancel') {
    if (!activeJob) return;
    setBusyAction(`job_${action}`);
    setErrorMsg('');
    try {
      const res = await authFetch(`/api/inference/jobs/${encodeURIComponent(activeJob.id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Job control failed.');
      const nextStatus =
        action === 'cancel' ? 'cancelled' : action === 'pause' ? 'paused' : 'processing';
      await updateDoc(doc(db, 'jobs', activeJob.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setActiveJob({ ...activeJob, status: nextStatus });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update job.');
    } finally {
      setBusyAction('');
    }
  }

  return (
    <DashboardShell title="Animation Studio">
      <div className="space-y-6">
        {/* Top Project Bar */}
        <div className="p-5 rounded-xl border border-white/10 bg-[#11131C] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Select project"
              value={selectedProjectId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedProjectId(nextId);
                const found = projects.find((p) => p.id === nextId);
                if (found) setRenameValue(found.name);
              }}
              className="px-3.5 py-2 text-sm rounded-lg bg-[#09090D] border border-white/10 text-white focus:outline-none focus:border-indigo-500"
            >
              {projects.length === 0 ? (
                <option value="">No projects yet</option>
              ) : (
                projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))
              )}
            </select>

            {selectedProject && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  aria-label="Rename project"
                  className="px-3 py-1.5 text-xs rounded-lg bg-[#09090D] border border-white/10 text-white w-44"
                />
                <button
                  type="button"
                  onClick={handleRenameProject}
                  disabled={busyAction === 'rename'}
                  className="px-3 py-1.5 text-xs font-medium border border-white/15 hover:bg-white/5 text-zinc-200 rounded-lg"
                >
                  Save Name
                </button>
                <button
                  type="button"
                  onClick={handleDeleteProject}
                  disabled={busyAction === 'delete_project'}
                  aria-label="Delete selected project"
                  className="p-2 text-xs text-red-400 hover:bg-red-500/10 rounded-lg border border-red-500/20"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <form onSubmit={handleCreateProject} className="flex items-center gap-2">
            <input
              type="text"
              placeholder="New project name..."
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg bg-[#09090D] border border-white/10 text-white w-48"
            />
            <button
              type="submit"
              disabled={busyAction === 'create_project'}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              New Project
            </button>
          </form>
        </div>

        {/* GPU Inference Configuration Banner */}
        {inferenceStatus && (!inferenceStatus.configured || !inferenceStatus.reachable) && (
          <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 flex items-start gap-3">
            <Cpu className="w-4 h-4 text-amber-300 mt-0.5 shrink-0" />
            <div className="space-y-1 text-xs">
              <p className="font-medium text-amber-200">
                GPU Inference Service: Not Configured
              </p>
              <p className="text-zinc-300 leading-relaxed">
                {inferenceStatus.message} You can create projects and store validated portraits/driving videos now; Reference Fusion and rendering will activate once your PersonaLive FastAPI worker is connected.
              </p>
            </div>
          </div>
        )}

        {/* Feedback Alerts */}
        {errorMsg && (
          <div className="p-4 rounded-xl border border-red-500/30 bg-red-500/10 flex items-center gap-2.5 text-xs text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 flex items-center gap-2.5 text-xs text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Consent Confirmation */}
        <label className="flex items-start gap-3 p-4 rounded-xl border border-white/10 bg-[#11131C] cursor-pointer">
          <input
            type="checkbox"
            checked={consentChecked}
            onChange={(e) => setConsentChecked(e.target.checked)}
            className="mt-0.5 rounded border-white/20 bg-[#09090D] text-indigo-600 focus:ring-indigo-500"
          />
          <span className="text-xs text-zinc-300 leading-relaxed">
            I confirm that I own or hold explicit written authorization for any identifiable likeness uploaded to this workspace, and I agree not to use generated outputs for impersonation, fraud, or deceptive media.
          </span>
        </label>

        {/* Main 3-Column Studio Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Column A: Reference Portrait & Fusion */}
          <div className="p-6 rounded-xl border border-white/10 bg-[#11131C] space-y-5 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-white">
                  1. Reference Portrait
                </h2>
                <span className="text-xs text-zinc-400">
                  {selectedProject?.referenceFused ? 'Fused' : 'Unfused'}
                </span>
              </div>

              {referenceAsset ? (
                <div className="space-y-3">
                  <div className="aspect-[3/4] w-full rounded-lg overflow-hidden border border-white/10 bg-black">
                    <SecureMedia
                      storageKey={referenceAsset.storageKey}
                      mimeType={referenceAsset.mimeType}
                      kind="image"
                      alt={referenceAsset.filename}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-zinc-400">
                    <span className="truncate">{referenceAsset.filename}</span>
                    <span className="font-mono shrink-0 ml-2">
                      {formatBytes(referenceAsset.sizeBytes)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="flex-1 text-center px-3 py-2 text-xs font-medium border border-white/15 hover:bg-white/5 text-zinc-200 rounded-lg cursor-pointer">
                      Replace
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleUploadMedia(file, 'reference_image');
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleRemoveAsset(referenceAsset)}
                      className="px-3 py-2 text-xs font-medium text-red-400 border border-red-500/20 hover:bg-red-500/10 rounded-lg"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <label
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const file = e.dataTransfer.files?.[0];
                    if (file) void handleUploadMedia(file, 'reference_image');
                  }}
                  className="h-64 rounded-lg border border-dashed border-white/20 hover:border-indigo-500/60 bg-[#09090D] flex flex-col items-center justify-center p-6 text-center cursor-pointer transition-colors"
                >
                  <Upload className="w-6 h-6 text-indigo-400 mb-3" />
                  <p className="text-sm font-medium text-white">Drop portrait image or browse</p>
                  <p className="text-xs text-zinc-500 mt-1">
                    JPG, PNG, WebP · min 256x256 · max 10 MB
                  </p>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    disabled={busyAction === 'upload_reference_image' || !selectedProject}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleUploadMedia(file, 'reference_image');
                    }}
                  />
                </label>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleFuseReference()}
              disabled={!referenceAsset || busyAction === 'fuse'}
              className="w-full px-4 py-2.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-lg transition-colors"
            >
              {busyAction === 'fuse' ? 'Fusing Reference...' : 'Fuse Reference'}
            </button>
          </div>

          {/* Column B: Driving Video & Settings */}
          <div className="p-6 rounded-xl border border-white/10 bg-[#11131C] space-y-5 flex flex-col justify-between">
            <div className="space-y-4">
              <h2 className="font-display text-base font-semibold text-white">
                2. Driving Video &amp; Parameters
              </h2>

              {drivingAsset ? (
                <div className="space-y-3">
                  <div className="aspect-video w-full rounded-lg overflow-hidden border border-white/10 bg-black">
                    <SecureMedia
                      storageKey={drivingAsset.storageKey}
                      mimeType={drivingAsset.mimeType}
                      kind="video"
                      alt={drivingAsset.filename}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-zinc-400">
                    <span className="truncate">{drivingAsset.filename}</span>
                    <button
                      type="button"
                      onClick={() => void handleRemoveAsset(drivingAsset)}
                      className="text-red-400 hover:text-red-300"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <label
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const file = e.dataTransfer.files?.[0];
                    if (file) void handleUploadMedia(file, 'driving_video');
                  }}
                  className="h-44 rounded-lg border border-dashed border-white/20 hover:border-indigo-500/60 bg-[#09090D] flex flex-col items-center justify-center p-5 text-center cursor-pointer transition-colors"
                >
                  <Film className="w-6 h-6 text-blue-400 mb-2" />
                  <p className="text-sm font-medium text-white">Drop driving video or browse</p>
                  <p className="text-xs text-zinc-500 mt-1">MP4, WebM, MOV · max 100 MB</p>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime"
                    className="hidden"
                    disabled={busyAction === 'upload_driving_video' || !selectedProject}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleUploadMedia(file, 'driving_video');
                    }}
                  />
                </label>
              )}

              <div className="space-y-3 pt-2 border-t border-white/10 text-xs">
                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="studio-fps" className="text-zinc-400">
                    Frame Rate (FPS)
                  </label>
                  <select
                    id="studio-fps"
                    value={fps}
                    onChange={(e) => setFps(Number(e.target.value))}
                    className="px-3 py-1.5 rounded-lg bg-[#09090D] border border-white/10 text-white font-mono"
                  >
                    <option value={24}>24 FPS</option>
                    <option value={30}>30 FPS</option>
                    <option value={60}>60 FPS</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="studio-res" className="text-zinc-400">
                    Output Resolution
                  </label>
                  <select
                    id="studio-res"
                    value={resolution}
                    onChange={(e) => setResolution(e.target.value)}
                    className="px-3 py-1.5 rounded-lg bg-[#09090D] border border-white/10 text-white font-mono"
                  >
                    <option value="512x512">512x512</option>
                    <option value="768x768">768x768</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-zinc-400">
                    <label htmlFor="studio-motion">Motion Scale</label>
                    <span className="font-mono text-white">{motionScale.toFixed(1)}</span>
                  </div>
                  <input
                    id="studio-motion"
                    type="range"
                    min={0.5}
                    max={1.5}
                    step={0.1}
                    value={motionScale}
                    onChange={(e) => setMotionScale(Number(e.target.value))}
                    className="w-full accent-indigo-500"
                  />
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleStartAnimation()}
              disabled={!referenceAsset || !drivingAsset || busyAction === 'animate'}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white rounded-lg transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              {busyAction === 'animate' ? 'Submitting Job...' : 'Start Animation'}
            </button>
          </div>

          {/* Column C: Job Progress & Generated Output */}
          <div className="p-6 rounded-xl border border-white/10 bg-[#11131C] space-y-5 flex flex-col justify-between">
            <div className="space-y-4">
              <h2 className="font-display text-base font-semibold text-white">
                3. Generated Output
              </h2>

              {outputAsset ? (
                <div className="space-y-3">
                  <div className="aspect-square w-full rounded-lg overflow-hidden border border-white/10 bg-black">
                    <SecureMedia
                      storageKey={outputAsset.storageKey}
                      mimeType={outputAsset.mimeType}
                      kind="video"
                      alt="Generated portrait animation"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await authFetch(
                        `/api/media/${encodeURIComponent(outputAsset.storageKey)}?mime=${encodeURIComponent(outputAsset.mimeType)}`
                      );
                      const blob = await res.blob();
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = outputAsset.filename || 'personaflow-render.mp4';
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Video
                  </button>
                </div>
              ) : (
                <div className="h-56 rounded-lg border border-white/10 bg-[#09090D] flex flex-col items-center justify-center p-6 text-center space-y-2">
                  <Film className="w-6 h-6 text-zinc-500" />
                  <p className="text-sm text-zinc-400">No rendered animation yet</p>
                  <p className="text-xs text-zinc-500">
                    Connect PersonaLive GPU inference and run Start Animation to generate MP4 output.
                  </p>
                </div>
              )}

              {activeJob && (
                <div className="p-4 rounded-lg bg-[#09090D] border border-white/10 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-zinc-300">{activeJob.id}</span>
                    <span className="capitalize text-cyan-400">{activeJob.status}</span>
                  </div>
                  <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-500 transition-all"
                      style={{ width: `${activeJob.progress}%` }}
                    />
                  </div>
                  {activeJob.errorMessage && (
                    <p className="text-red-300 text-xs">{activeJob.errorMessage}</p>
                  )}
                  {(activeJob.status === 'queued' ||
                    activeJob.status === 'processing' ||
                    activeJob.status === 'paused') && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void handleJobControl(activeJob.status === 'paused' ? 'resume' : 'pause')
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 border border-white/15 rounded hover:bg-white/5"
                      >
                        {activeJob.status === 'paused' ? (
                          <>
                            <RefreshCw className="w-3 h-3" /> Resume
                          </>
                        ) : (
                          <>
                            <Pause className="w-3 h-3" /> Pause
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleJobControl('cancel')}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 border border-red-500/20 text-red-400 rounded hover:bg-red-500/10"
                      >
                        <Square className="w-3 h-3" /> Stop
                      </button>
                    </div>
                  )}
                  {(activeJob.status === 'failed' || activeJob.status === 'cancelled') && (
                    <button
                      type="button"
                      onClick={() => void handleStartAnimation()}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 border border-white/15 rounded hover:bg-white/5 text-white"
                    >
                      <RotateCcw className="w-3 h-3" /> Retry Animation Job
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-white/10 space-y-1.5 text-xs text-zinc-400">
              <div className="flex justify-between">
                <span>Render Profile</span>
                <span className="font-mono text-zinc-200">
                  {resolution} · {fps} FPS · {motionScale.toFixed(1)}x
                </span>
              </div>
              {selectedProject && (
                <div className="flex justify-between">
                  <span>Project State</span>
                  <span className="capitalize text-zinc-200">
                    {selectedProject.status.replace('_', ' ')}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}

export default function StudioPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#09090D] flex items-center justify-center text-xs text-zinc-400">
          Loading Animation Studio...
        </div>
      }
    >
      <StudioContent />
    </Suspense>
  );
}
