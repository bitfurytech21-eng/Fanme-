'use client';

import React, { useEffect, useRef, useState } from 'react';
import { collection, doc, getDocs, limit, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { AlertCircle, Camera, CameraOff, CheckCircle2, Cpu, Radio, Square } from 'lucide-react';
import { db } from '@/lib/firebase';
import { OperationType, handleFirestoreError } from '@/lib/firestore-errors';
import { useAuth } from '@/components/auth-provider';
import { DashboardShell } from '@/components/dashboard-shell';
import { SecureMedia } from '@/components/secure-media';
import type { InferenceServiceStatus, MediaAssetRecord } from '@/lib/types';

export default function LiveStudioPage() {
  const { user, authReady, authFetch } = useAuth();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const outputCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const loopTimerRef = useRef<number | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [referenceAssets, setReferenceAssets] = useState<MediaAssetRecord[]>([]);
  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [fusedAssetId, setFusedAssetId] = useState('');
  const [fusing, setFusing] = useState(false);
  const [targetFps, setTargetFps] = useState(30);
  const [inferenceStatus, setInferenceStatus] = useState<InferenceServiceStatus | null>(null);
  const [liveState, setLiveState] = useState<'idle' | 'connecting' | 'streaming' | 'error'>('idle');
  const [sessionId, setSessionId] = useState('');
  const [streamError, setStreamError] = useState('');
  const [streamNotice, setStreamNotice] = useState('');
  const [measuredLatencyMs, setMeasuredLatencyMs] = useState<number | null>(null);
  const [measuredFps, setMeasuredFps] = useState<number | null>(null);

  const selectedAsset = referenceAssets.find((a) => a.id === selectedAssetId) || null;

  useEffect(() => {
    let active = true;
    async function init() {
      if (!authReady || !user) return;
      try {
        const [assetsSnap, statusRes] = await Promise.all([
          getDocs(
            query(
              collection(db, 'media_assets'),
              where('ownerId', '==', user.uid),
              limit(50)
            )
          ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'media_assets')),
          fetch('/api/inference/status').then((r) => r.json() as Promise<InferenceServiceStatus>),
        ]);
        if (!active) return;
        const portraits = assetsSnap.docs
          .map((d) => d.data() as MediaAssetRecord)
          .filter((a) => a.kind === 'reference_image');
        setReferenceAssets(portraits);
        if (portraits.length > 0) setSelectedAssetId(portraits[0].id);
        setInferenceStatus(statusRes);
      } catch (err) {
        console.error('Live studio load error:', err);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [authReady, user]);

  useEffect(() => {
    return () => {
      if (loopTimerRef.current) window.clearInterval(loopTimerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (socketRef.current) {
        socketRef.current.close();
      }
    };
  }, []);

  async function handleEnableCamera() {
    setCameraError('');
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Browser camera capture API is unavailable in this context.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 512 }, height: { ideal: 512 }, frameRate: { ideal: targetFps } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraActive(true);
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? err.message
          : 'Camera permission denied. Allow webcam access in browser settings.'
      );
    }
  }

  function handleStopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    if (liveState === 'streaming') {
      void handleStopLiveStream();
    }
  }

  async function handleFusePortrait() {
    if (!selectedAsset) return;
    setStreamError('');
    setStreamNotice('');
    setFusing(true);
    try {
      const res = await authFetch('/api/inference/fuse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: selectedAsset.projectId,
          storageKey: selectedAsset.storageKey,
          mimeType: selectedAsset.mimeType,
          filename: selectedAsset.filename,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Reference fusion unavailable.');
      }
      await updateDoc(doc(db, 'projects', selectedAsset.projectId), {
        referenceFused: true,
        fusedAt: serverTimestamp(),
        status: 'reference_fused',
        updatedAt: serverTimestamp(),
      });
      setFusedAssetId(selectedAsset.id);
      setStreamNotice('Reference portrait fused into GPU memory for live streaming.');
    } catch (err) {
      setStreamError(err instanceof Error ? err.message : 'Reference fusion failed.');
    } finally {
      setFusing(false);
    }
  }

  async function handleStartLiveStream() {
    setStreamError('');
    setStreamNotice('');
    if (!cameraActive) {
      setStreamError('Enable your webcam feed before starting live portrait streaming.');
      return;
    }
    if (!selectedAsset) {
      setStreamError('Select a reference portrait from your library first.');
      return;
    }
    if (!inferenceStatus?.configured || !inferenceStatus.liveStreamingSupported) {
      setStreamError(
        'Live streaming is not configured: connect a CUDA-enabled PersonaLive FastAPI worker via PERSONALIVE_API_URL.'
      );
      return;
    }

    setLiveState('connecting');
    const started = Date.now();
    try {
      const res = await authFetch('/api/inference/live-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: selectedAsset.projectId,
          referenceStorageKey: selectedAsset.storageKey,
          targetFps,
          action: 'start',
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        session_id?: string;
        ws_url?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Unable to initialize live streaming session.');
      }
      setMeasuredLatencyMs(Date.now() - started);
      setSessionId(data.session_id || '');

      if (data.ws_url) {
        const ws = new WebSocket(data.ws_url);
        ws.binaryType = 'arraybuffer';
        socketRef.current = ws;
        let lastFrameSentAt = Date.now();
        let frameCounter = 0;
        let fpsWindowStart = Date.now();

        ws.onopen = () => {
          setLiveState('streaming');
          const intervalMs = Math.max(16, Math.round(1000 / targetFps));
          loopTimerRef.current = window.setInterval(() => {
            const vid = videoRef.current;
            const cap = captureCanvasRef.current;
            if (!vid || !cap || ws.readyState !== WebSocket.OPEN) return;
            const ctx = cap.getContext('2d');
            if (!ctx) return;
            ctx.drawImage(vid, 0, 0, cap.width, cap.height);
            cap.toBlob(
              (blob) => {
                if (blob && ws.readyState === WebSocket.OPEN) {
                  lastFrameSentAt = Date.now();
                  ws.send(blob);
                }
              },
              'image/jpeg',
              0.8
            );
          }, intervalMs);
        };

        ws.onmessage = async (event) => {
          if (event.data instanceof ArrayBuffer) {
            setMeasuredLatencyMs(Date.now() - lastFrameSentAt);
            frameCounter += 1;
            const elapsed = Date.now() - fpsWindowStart;
            if (elapsed >= 1000) {
              setMeasuredFps(Math.round((frameCounter * 1000) / elapsed));
              frameCounter = 0;
              fpsWindowStart = Date.now();
            }
            const blob = new Blob([event.data], { type: 'image/jpeg' });
            const bitmap = await createImageBitmap(blob);
            const outCanvas = outputCanvasRef.current;
            if (outCanvas) {
              const ctx = outCanvas.getContext('2d');
              if (ctx) {
                ctx.drawImage(bitmap, 0, 0, outCanvas.width, outCanvas.height);
              }
            }
            bitmap.close();
          }
        };

        ws.onerror = () => {
          setLiveState('error');
          setStreamError('Live inference WebSocket connection failed.');
        };

        ws.onclose = () => {
          if (loopTimerRef.current) {
            window.clearInterval(loopTimerRef.current);
            loopTimerRef.current = null;
          }
        };
      } else {
        setLiveState('streaming');
      }
    } catch (err) {
      setLiveState('error');
      setStreamError(err instanceof Error ? err.message : 'Live stream connection failed.');
    }
  }

  async function handleStopLiveStream() {
    if (loopTimerRef.current) {
      window.clearInterval(loopTimerRef.current);
      loopTimerRef.current = null;
    }
    if (socketRef.current) {
      socketRef.current.close();
      socketRef.current = null;
    }
    if (sessionId && selectedAsset) {
      try {
        await authFetch('/api/inference/live-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            projectId: selectedAsset.projectId,
            action: 'stop',
            sessionId,
          }),
        });
      } catch {
        // Ignore stop errors
      }
    }
    setSessionId('');
    setMeasuredFps(null);
    setLiveState('idle');
  }

  return (
    <DashboardShell title="Live Studio">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-white">
              Live Portrait Studio
            </h1>
            <p className="text-sm text-zinc-400">
              Drive a fused reference portrait directly from your live camera feed.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono">
            <span className="text-zinc-400">Target FPS:</span>
            <select
              aria-label="Target FPS"
              value={targetFps}
              onChange={(e) => setTargetFps(Number(e.target.value))}
              className="px-3 py-1.5 rounded-lg bg-[#11131C] border border-white/10 text-white"
            >
              <option value={15}>15 FPS</option>
              <option value={24}>24 FPS</option>
              <option value={30}>30 FPS</option>
              <option value={60}>60 FPS</option>
            </select>
          </div>
        </div>

        {/* GPU Readiness Banner */}
        {inferenceStatus && (!inferenceStatus.configured || !inferenceStatus.liveStreamingSupported) && (
          <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 flex items-start gap-3">
            <Cpu className="w-4 h-4 text-amber-300 mt-0.5 shrink-0" />
            <div className="space-y-1 text-xs">
              <p className="font-medium text-amber-200">
                Real-Time GPU Streaming: Not Configured
              </p>
              <p className="text-zinc-300 leading-relaxed">
                Live portrait synthesis requires a running CUDA PersonaLive FastAPI WebSocket worker (PERSONALIVE_API_URL). Camera preview and portrait selection remain active, and live animation is never simulated with prerecorded video.
              </p>
            </div>
          </div>
        )}

        {(cameraError || streamError) && (
          <div className="p-4 rounded-xl border border-red-500/30 bg-red-500/10 flex items-center gap-2.5 text-xs text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{cameraError || streamError}</span>
          </div>
        )}

        {streamNotice && (
          <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 flex items-center gap-2.5 text-xs text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{streamNotice}</span>
          </div>
        )}

        <canvas ref={captureCanvasRef} width={512} height={512} className="hidden" />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Webcam Capture */}
          <div className="p-6 rounded-xl border border-white/10 bg-[#11131C] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-white">1. Webcam Input</h2>
              <span className="text-xs text-zinc-400">
                {cameraActive ? 'Camera Active' : 'Camera Off'}
              </span>
            </div>

            <div className="aspect-[4/3] w-full rounded-lg overflow-hidden border border-white/10 bg-black flex items-center justify-center relative">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
              />
              {!cameraActive && (
                <div className="text-center p-4 space-y-2">
                  <CameraOff className="w-6 h-6 text-zinc-500 mx-auto" />
                  <p className="text-xs text-zinc-400">Grant camera access to capture driving motion</p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={cameraActive ? handleStopCamera : () => void handleEnableCamera()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium bg-white/10 hover:bg-white/15 text-white rounded-lg"
            >
              {cameraActive ? (
                <>
                  <CameraOff className="w-3.5 h-3.5" /> Disable Camera
                </>
              ) : (
                <>
                  <Camera className="w-3.5 h-3.5" /> Enable Camera
                </>
              )}
            </button>
          </div>

          {/* Reference Portrait Selection & Fusion */}
          <div className="p-6 rounded-xl border border-white/10 bg-[#11131C] space-y-4 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-white">
                  2. Reference Portrait
                </h2>
                <span className="text-xs text-zinc-400">
                  {fusedAssetId && fusedAssetId === selectedAssetId ? 'Fused' : 'Ready'}
                </span>
              </div>

              <select
                aria-label="Select reference portrait"
                value={selectedAssetId}
                onChange={(e) => setSelectedAssetId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg bg-[#09090D] border border-white/10 text-white"
              >
                {referenceAssets.length === 0 ? (
                  <option value="">No uploaded portraits found</option>
                ) : (
                  referenceAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.filename}
                    </option>
                  ))
                )}
              </select>

              <div className="aspect-[4/3] w-full rounded-lg overflow-hidden border border-white/10 bg-[#09090D]">
                {selectedAsset ? (
                  <SecureMedia
                    storageKey={selectedAsset.storageKey}
                    mimeType={selectedAsset.mimeType}
                    kind="image"
                    alt={selectedAsset.filename}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center p-4 text-xs text-zinc-500 text-center">
                    Upload a portrait in Animation Studio to drive it live here.
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={!selectedAsset || fusing}
              onClick={() => void handleFusePortrait()}
              className="w-full px-4 py-2.5 text-xs font-medium border border-white/15 hover:bg-white/5 disabled:opacity-40 text-white rounded-lg"
            >
              {fusing ? 'Fusing Portrait...' : 'Fuse Selected Portrait'}
            </button>
          </div>

          {/* Live Output & Telemetry */}
          <div className="p-6 rounded-xl border border-white/10 bg-[#11131C] space-y-4 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-white">
                  3. Live Output Stream
                </h2>
                <span className="text-xs font-mono text-zinc-400 capitalize">{liveState}</span>
              </div>

              <div className="aspect-[4/3] w-full rounded-lg border border-white/10 bg-[#09090D] flex flex-col items-center justify-center relative overflow-hidden">
                <canvas
                  ref={outputCanvasRef}
                  width={512}
                  height={512}
                  className={`w-full h-full object-cover ${liveState === 'streaming' ? 'block' : 'hidden'}`}
                />
                {liveState !== 'streaming' && (
                  <div className="p-6 text-center space-y-2">
                    <Radio className="w-6 h-6 text-zinc-500 mx-auto" />
                    <p className="text-xs text-zinc-400">
                      Live output canvas connects via WebSocket when the PersonaLive GPU worker is active.
                    </p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-[#09090D] border border-white/10">
                  <p className="text-zinc-500">Stream FPS</p>
                  <p className="font-mono tabular-nums text-white mt-0.5">
                    {measuredFps !== null ? `${measuredFps} FPS` : `${targetFps} FPS target`}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-[#09090D] border border-white/10">
                  <p className="text-zinc-500">Frame Latency</p>
                  <p className="font-mono tabular-nums text-white mt-0.5">
                    {measuredLatencyMs !== null ? `${measuredLatencyMs} ms` : '—'}
                  </p>
                </div>
              </div>
            </div>

            {liveState === 'streaming' ? (
              <button
                type="button"
                onClick={() => void handleStopLiveStream()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium bg-red-600 hover:bg-red-500 text-white rounded-lg"
              >
                <Square className="w-3.5 h-3.5" />
                Stop Live Animation
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleStartLiveStream()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg"
              >
                <Radio className="w-3.5 h-3.5" />
                Start Live Animation
              </button>
            )}
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
