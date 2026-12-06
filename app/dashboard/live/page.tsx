'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { addDoc, collection, doc, getDoc, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { AlertCircle, Camera, CameraOff, Link2, Mic, MicOff, Phone, PhoneOff, Share2, Video } from 'lucide-react';
import { db } from '@/lib/firebase';
import { useAuth } from '@/components/auth-provider';
import { DashboardShell } from '@/components/dashboard-shell';

type EffectId = 'natural' | 'bright' | 'vivid' | 'mono' | 'soft';
const EFFECTS: { id: EffectId; label: string; filter: string }[] = [
  { id: 'natural', label: 'Natural', filter: 'none' },
  { id: 'bright', label: 'Bright', filter: 'brightness(1.12) contrast(1.04)' },
  { id: 'vivid', label: 'Vivid', filter: 'saturate(1.35) contrast(1.08)' },
  { id: 'mono', label: 'Mono', filter: 'grayscale(1)' },
  { id: 'soft', label: 'Soft focus', filter: 'brightness(1.06) saturate(1.08)' },
];
const turnUrls = (process.env.NEXT_PUBLIC_TURN_URL || '').split(',').map((url) => url.trim()).filter(Boolean);
const turnConfigured = turnUrls.length > 0 && Boolean(process.env.NEXT_PUBLIC_TURN_USERNAME) && Boolean(process.env.NEXT_PUBLIC_TURN_CREDENTIAL);
const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    ...(turnConfigured ? [{
      urls: turnUrls,
      username: process.env.NEXT_PUBLIC_TURN_USERNAME,
      credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL,
    }] : []),
  ],
};

export default function LiveStudioPage() {
  const { user, authReady } = useAuth();
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const outputCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const outgoingStreamRef = useRef<MediaStream | null>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const frameRef = useRef<number | null>(null);
  const unsubsRef = useRef<Array<() => void>>([]);
  const effectRef = useRef<EffectId>('natural');
  const [cameraOn, setCameraOn] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [effect, setEffect] = useState<EffectId>('natural');
  const [recipientUid, setRecipientUid] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [callId, setCallId] = useState('');
  const [callState, setCallState] = useState<'idle' | 'calling' | 'ringing' | 'connected' | 'ended'>('idle');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => { effectRef.current = effect; }, [effect]);
  const stopMedia = useCallback(() => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    unsubsRef.current.forEach((unsubscribe) => unsubscribe());
    unsubsRef.current = [];
    peerRef.current?.close();
    peerRef.current = null;
    outgoingStreamRef.current?.getTracks().forEach((track) => track.stop());
    outgoingStreamRef.current = null;
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    if (cameraVideoRef.current) cameraVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    setCameraOn(false);
    setMicOn(true);
  }, []);
  useEffect(() => () => stopMedia(), [stopMedia]);

  const ensureCamera = useCallback(async () => {
    if (!user || !user.emailVerified) throw new Error('Sign in with a verified email address to use live calls.');
    if (cameraStreamRef.current && outgoingStreamRef.current) return outgoingStreamRef.current;
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access requires HTTPS and a supported browser.');
    const raw = await navigator.mediaDevices.getUserMedia({ audio: true, video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
    cameraStreamRef.current = raw;
    if (cameraVideoRef.current) {
      cameraVideoRef.current.srcObject = raw;
      await cameraVideoRef.current.play().catch(() => undefined);
    }
    const canvas = outputCanvasRef.current;
    if (!canvas) throw new Error('Camera output canvas is unavailable.');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to initialize camera effects.');
    const draw = () => {
      const video = cameraVideoRef.current;
      if (video && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        ctx.save();
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.filter = EFFECTS.find((item) => item.id === effectRef.current)?.filter || 'none';
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        ctx.restore();
      }
      frameRef.current = requestAnimationFrame(draw);
    };
    draw();
    const processed = canvas.captureStream(30);
    raw.getAudioTracks().forEach((track) => processed.addTrack(track));
    outgoingStreamRef.current = processed;
    setCameraOn(true);
    return processed;
  }, [user]);

  const createPeer = useCallback(async (stream: MediaStream) => {
    const peer = new RTCPeerConnection(ICE_SERVERS);
    peerRef.current = peer;
    stream.getTracks().forEach((track) => peer.addTrack(track, stream));
    peer.ontrack = (event) => {
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = event.streams[0] || new MediaStream([event.track]);
        void remoteVideoRef.current.play().catch(() => undefined);
      }
    };
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === 'connected') setCallState('connected');
      if (peer.connectionState === 'failed') setError('The call failed to connect. A TURN relay server may be required for this network.');
    };
    return peer;
  }, []);

  const startCall = async () => {
    setError(''); setNotice('');
    try {
      const stream = await ensureCamera();
      const peer = await createPeer(stream);
      const callRef = doc(collection(db, 'calls'));
      await setDoc(callRef, { callerId: user!.uid, calleeId: recipientUid.trim(), state: 'ringing', offer: null, answer: null, createdAt: serverTimestamp() });
      setCallId(callRef.id);
      setCallState('calling');
      peer.onicecandidate = async (event) => {
        if (event.candidate) await addDoc(collection(db, 'calls', callRef.id, 'callerCandidates'), event.candidate.toJSON());
      };
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      await updateDoc(callRef, { offer: { type: offer.type, sdp: offer.sdp } });
      const answerUnsub = onSnapshot(callRef, async (snapshot) => {
        const data = snapshot.data();
        if (data?.answer && peer.signalingState === 'have-local-offer') {
          await peer.setRemoteDescription(new RTCSessionDescription(data.answer as RTCSessionDescriptionInit));
          setCallState('ringing');
        }
        if (data?.state === 'ended') setCallState('ended');
      });
      const candidatesUnsub = onSnapshot(collection(db, 'calls', callRef.id, 'calleeCandidates'), (snapshot) => {
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'added') void peer.addIceCandidate(new RTCIceCandidate(change.doc.data() as RTCIceCandidateInit)).catch(() => undefined);
        });
      });
      unsubsRef.current.push(answerUnsub, candidatesUnsub);
      setNotice('Call invitation created. Share the call link with the other participant.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start the call.');
      stopMedia();
    }
  };

  const joinCall = async () => {
    setError(''); setNotice('');
    const id = joinCode.trim();
    if (!/^[A-Za-z0-9_-]{10,128}$/.test(id)) { setError('Enter a valid Fanme call ID.'); return; }
    try {
      const callRef = doc(db, 'calls', id);
      const snapshot = await getDoc(callRef);
      if (!snapshot.exists()) throw new Error('This call invitation was not found.');
      const data = snapshot.data();
      if (!data.offer || data.state === 'ended') throw new Error('This call is no longer available.');
      if (data.callerId === user?.uid) throw new Error('Open the invitation on another account to join your own call.');
      if (data.calleeId && data.calleeId !== user?.uid) throw new Error('This invitation is addressed to another account.');
      const stream = await ensureCamera();
      await updateDoc(callRef, { calleeId: user!.uid, state: 'connecting' });
      const peer = await createPeer(stream);
      peer.onicecandidate = async (event) => {
        if (event.candidate) await addDoc(collection(db, 'calls', id, 'calleeCandidates'), event.candidate.toJSON());
      };
      await peer.setRemoteDescription(new RTCSessionDescription(data.offer as RTCSessionDescriptionInit));
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      await updateDoc(callRef, { answer: { type: answer.type, sdp: answer.sdp }, state: 'connecting' });
      const candidatesUnsub = onSnapshot(collection(db, 'calls', id, 'callerCandidates'), (candidateSnapshot) => {
        candidateSnapshot.docChanges().forEach((change) => {
          if (change.type === 'added') void peer.addIceCandidate(new RTCIceCandidate(change.doc.data() as RTCIceCandidateInit)).catch(() => undefined);
        });
      });
      const callUnsub = onSnapshot(callRef, (callSnapshot) => {
        if (callSnapshot.data()?.state === 'ended') setCallState('ended');
      });
      unsubsRef.current.push(candidatesUnsub, callUnsub);
      setCallId(id);
      setCallState('calling');
      setNotice('Joining Fanme call…');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join this call.');
      stopMedia();
    }
  };

  const endCall = async () => {
    if (callId) {
      try { await updateDoc(doc(db, 'calls', callId), { state: 'ended' }); } catch { /* already closed */ }
    }
    stopMedia();
    setCallState('ended');
    setNotice('Call ended. Your camera and microphone have been stopped.');
  };
  const shareCall = async () => {
    if (!callId) return;
    const url = `${window.location.origin}/dashboard/live?call=${callId}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Join my Fanme call', text: 'Join me on Fanme', url });
      else { await navigator.clipboard.writeText(url); setNotice('Call invitation link copied.'); }
    } catch { /* sharing cancelled */ }
  };
  useEffect(() => {
    const incoming = new URLSearchParams(window.location.search).get('call');
    if (incoming) setJoinCode(incoming);
  }, []);
  const toggleCamera = () => {
    const next = !cameraOn;
    cameraStreamRef.current?.getVideoTracks().forEach((track) => { track.enabled = next; });
    setCameraOn(next);
  };
  const toggleMic = () => {
    const next = !micOn;
    cameraStreamRef.current?.getAudioTracks().forEach((track) => { track.enabled = next; });
    setMicOn(next);
  };

  return (
    <DashboardShell title="Live Studio">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div><p className="text-xs uppercase tracking-[0.2em] text-indigo-300">Fanme Live</p><h1 className="text-2xl font-semibold text-white">Live camera & calls</h1><p className="mt-1 text-sm text-zinc-400">Apply camera looks and connect face-to-face with another Fanme user.</p></div>
          <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-zinc-300">{callState === 'connected' ? 'Connected' : callState === 'calling' || callState === 'ringing' ? 'Call in progress' : 'Ready'}</span>
        </header>
        {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}
        {notice && <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-sm text-emerald-200">{notice}</div>}
        <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
          <section className="space-y-4 rounded-2xl border border-white/10 bg-[#11131C] p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div><div className="mb-2 flex items-center justify-between text-xs text-zinc-400"><span>Your camera</span><span>{cameraOn ? 'Live' : 'Off'}</span></div><div className="relative aspect-video overflow-hidden rounded-xl bg-black"><video ref={cameraVideoRef} autoPlay muted playsInline className="hidden" /><canvas ref={outputCanvasRef} width={1280} height={720} className="h-full w-full object-cover" />{!cameraOn && <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-sm text-zinc-500"><CameraOff className="h-7 w-7" />Camera preview appears here</div>}</div></div>
              <div><div className="mb-2 flex items-center justify-between text-xs text-zinc-400"><span>Other participant</span><span>{callState === 'connected' ? 'Connected' : 'Waiting'}</span></div><div className="relative aspect-video overflow-hidden rounded-xl bg-black"><video ref={remoteVideoRef} autoPlay playsInline className="h-full w-full object-cover" />{callState !== 'connected' && <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-sm text-zinc-500"><Video className="h-7 w-7" />Remote video appears when connected</div>}</div></div>
            </div>
            <div><p className="mb-2 text-xs font-medium uppercase tracking-wider text-zinc-400">Camera effects</p><div className="flex flex-wrap gap-2">{EFFECTS.map((item) => <button key={item.id} type="button" onClick={() => setEffect(item.id)} className={`rounded-lg border px-3 py-2 text-xs ${effect === item.id ? 'border-indigo-400 bg-indigo-500/15 text-white' : 'border-white/10 text-zinc-400 hover:bg-white/5'}`}>{item.label}</button>)}</div><p className="mt-2 text-xs text-zinc-500">These are real-time image adjustments, not AI identity or face replacement.</p></div>
            <div className="flex flex-wrap gap-2">
              {callState === 'connected' || callState === 'calling' || callState === 'ringing' ? <><button onClick={toggleMic} className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 text-sm text-white">{micOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}{micOn ? 'Mute' : 'Unmute'}</button><button onClick={toggleCamera} className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 text-sm text-white">{cameraOn ? <Camera className="h-4 w-4" /> : <CameraOff className="h-4 w-4" />}{cameraOn ? 'Camera off' : 'Camera on'}</button><button onClick={() => void endCall()} className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white"><PhoneOff className="h-4 w-4" />End call</button></> : <button onClick={() => cameraOn ? toggleCamera() : void ensureCamera().catch((e) => setError(e.message))} className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-4 py-2 text-sm text-white">{cameraOn ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}{cameraOn ? 'Disable camera' : 'Enable camera'}</button>}
            </div>
          </section>
          <section className="space-y-5 rounded-2xl border border-white/10 bg-[#11131C] p-5">
            <div><h2 className="font-semibold text-white">Start a call</h2><p className="mt-1 text-xs text-zinc-400">Create an invitation and share it with another Fanme user.</p><label className="mt-4 block text-xs text-zinc-400">Recipient user ID (optional)</label><input value={recipientUid} onChange={(e) => setRecipientUid(e.target.value)} placeholder="Leave blank for a shareable invite" className="mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400" /><button onClick={() => void startCall()} disabled={!authReady || !user || callState === 'calling' || callState === 'connected'} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-3 text-sm font-medium text-white disabled:opacity-40"><Phone className="h-4 w-4" />Create call invitation</button></div>
            {callId && <div className="rounded-xl border border-white/10 bg-black/20 p-3"><p className="text-xs text-zinc-400">Current call ID</p><p className="mt-1 break-all font-mono text-xs text-white">{callId}</p><button onClick={() => void shareCall()} className="mt-3 inline-flex items-center gap-2 text-xs text-indigo-300"><Share2 className="h-4 w-4" />Share invitation link</button></div>}
            <div className="border-t border-white/10 pt-4"><h2 className="font-semibold text-white">Join a call</h2><label className="mt-3 block text-xs text-zinc-400">Fanme call ID</label><input value={joinCode} onChange={(e) => setJoinCode(e.target.value)} placeholder="Paste a call ID or open an invite link" className="mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-400" /><button onClick={() => void joinCall()} disabled={!authReady || !user || callState === 'calling' || callState === 'connected'} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-4 py-3 text-sm text-white hover:bg-white/5 disabled:opacity-40"><Link2 className="h-4 w-4" />Join call</button></div>
            <p className="text-xs leading-relaxed text-zinc-500">Share Fanme invitations through WhatsApp, Messenger or Telegram. Replacing their internal mobile-call cameras is not supported. Desktop virtual-camera drivers and native mobile apps remain separate releases.</p>
          </section>
        </div>
      </div>
    </DashboardShell>
  );
}
