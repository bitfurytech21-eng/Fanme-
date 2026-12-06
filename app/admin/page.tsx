'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Cpu, HardDrive, RefreshCw, Shield, Users } from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { DashboardShell } from '@/components/dashboard-shell';
import { DEFAULT_PRICING_PLANS, formatBytes } from '@/lib/plans';
import type { AbuseReportRecord, AnimationJobRecord, InferenceServiceStatus, PlatformSettingsRecord, PricingPlanRecord, UserProfile } from '@/lib/types';

type AdminData = {
  users: UserProfile[];
  jobs: AnimationJobRecord[];
  plans: PricingPlanRecord[];
  reports: AbuseReportRecord[];
  inquiries: Array<{ id: string; name: string; email: string; subject: string; message: string }>;
  activities: Array<{ id: string; action: string; summary: string }>;
  settings: PlatformSettingsRecord;
};

export default function AdminConsolePage() {
  const { user, authReady, isAdmin, authFetch } = useAuth();
  const [data, setData] = useState<AdminData>({
    users: [], jobs: [], plans: DEFAULT_PRICING_PLANS, reports: [], inquiries: [], activities: [],
    settings: { id: 'global', maintenanceMode: false, allowNewRegistrations: true, defaultTrialCredits: 50, maxUploadMb: 100, retentionDays: 14 },
  });
  const [jobFilter, setJobFilter] = useState<'all' | 'failed' | 'processing'>('all');
  const [gpuStatus, setGpuStatus] = useState<InferenceServiceStatus | null>(null);
  const [globalStorage, setGlobalStorage] = useState<{ totalBytes: number; fileCount: number } | null>(null);
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);

  const postAction = useCallback(async (payload: Record<string, unknown>) => {
    const response = await authFetch('/api/admin', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Administrator request failed.');
    return result;
  }, [authFetch]);

  const loadAdminData = useCallback(async () => {
    if (!authReady || !user || !isAdmin) { setLoading(false); return; }
    setLoading(true);
    try {
      const [response, gpu, storage] = await Promise.all([
        authFetch('/api/admin'), fetch('/api/inference/status').then((r) => r.json()),
        authFetch('/api/media/usage?scope=global').then((r) => r.json()),
      ]);
      if (!response.ok) throw new Error('Unable to load administrator data.');
      setData((await response.json()) as AdminData);
      setGpuStatus(gpu);
      setGlobalStorage(storage);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Admin data could not be loaded.');
    } finally { setLoading(false); }
  }, [authReady, user, isAdmin, authFetch]);

  useEffect(() => { void loadAdminData(); }, [loadAdminData]);

  async function runAction(payload: Record<string, unknown>, message: string) {
    try { await postAction(payload); setNotice(message); await loadAdminData(); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Action failed.'); }
  }

  const failedJobs = data.jobs.filter((job) => job.status === 'failed');
  const filteredJobs = data.jobs.filter((job) => jobFilter === 'failed' ? job.status === 'failed' : jobFilter === 'processing' ? ['processing', 'queued'].includes(job.status) : true);

  if (authReady && !isAdmin) return <DashboardShell title="Restricted"><div className="max-w-lg p-6 rounded-xl border border-red-500/30 bg-red-500/10 space-y-2"><div className="flex items-center gap-2 text-red-300 font-medium text-sm"><Shield className="w-4 h-4" />Administrator Access Required</div><p className="text-xs text-zinc-300">Your account does not hold verified administrator privileges.</p></div></DashboardShell>;

  return (
    <DashboardShell title="Admin Console">
      <div className="space-y-8">
        <div><h1 className="font-display text-2xl font-semibold text-white">Administrator Console</h1><p className="text-sm text-zinc-400">Role-restricted operations for users, credits, plans, inference, storage and safety.</p></div>
        {notice && <div className="p-3 rounded-lg bg-white/5 border border-white/10 text-xs text-zinc-200">{notice}</div>}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Metric icon={<Users className="w-3.5 h-3.5" />} label="Registered Users" value={loading ? '—' : String(data.users.length)} />
          <Metric icon={<Activity className="w-3.5 h-3.5" />} label="Jobs / Failures" value={loading ? '—' : `${data.jobs.length} / ${failedJobs.length}`} />
          <div className="p-5 rounded-xl border border-white/10 bg-[#11131C] space-y-1"><div className="flex items-center justify-between text-xs text-zinc-400"><span className="inline-flex items-center gap-1.5"><Cpu className="w-3.5 h-3.5" />Inference service</span><button type="button" onClick={() => void fetch('/api/inference/status').then(r => r.json()).then(setGpuStatus)}><RefreshCw className="w-3 h-3" /></button></div><p className="text-sm font-medium text-white">{gpuStatus?.reachable ? gpuStatus.gpuName || 'Connected' : 'Not connected'}</p></div>
          <div className="p-5 rounded-xl border border-white/10 bg-[#11131C] space-y-1"><div className="flex items-center gap-2 text-xs text-zinc-400"><HardDrive className="w-3.5 h-3.5" />Media Storage</div><p className="font-mono text-xl text-white">{globalStorage ? `${formatBytes(globalStorage.totalBytes)} (${globalStorage.fileCount})` : '—'}</p></div>
        </div>
        <section className="rounded-xl border border-white/10 bg-[#11131C] overflow-hidden">
          <h2 className="px-5 py-4 border-b border-white/10 font-semibold text-white">Users, subscriptions and credits</h2>
          <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="text-zinc-400"><tr>{['User','Role','Plan','Status','Credits','Actions'].map(x => <th key={x} className="p-3">{x}</th>)}</tr></thead><tbody className="divide-y divide-white/10">{data.users.map((u) => <tr key={u.uid}><td className="p-3"><p className="text-white">{u.displayName}</p><p className="text-zinc-500">{u.email}</p></td><td className="p-3">{u.role}</td><td className="p-3">{u.planId}</td><td className="p-3">{u.status}</td><td className="p-3">{u.creditsRemaining}</td><td className="p-3 whitespace-nowrap space-x-2"><button className="text-indigo-300" onClick={() => void runAction({action:'adjustCredits',userId:u.uid,delta:50},'Added 50 credits.')}>+50</button><button className="text-zinc-300" onClick={() => void runAction({action:'adjustCredits',userId:u.uid,delta:-25},'Removed 25 credits.')}>-25</button><button className="text-amber-300" onClick={() => void runAction({action:'updateUserStatus',userId:u.uid,status:u.status === 'active' ? 'suspended' : 'active'},'User status updated.')}>{u.status === 'active' ? 'Suspend' : 'Activate'}</button></td></tr>)}</tbody></table></div>
        </section>
        <section className="rounded-xl border border-white/10 bg-[#11131C] overflow-hidden">
          <div className="p-4 border-b border-white/10 flex items-center justify-between"><h2 className="font-semibold text-white">Animation jobs</h2><select className="bg-[#09090D] border border-white/10 rounded p-2 text-xs" value={jobFilter} onChange={e => setJobFilter(e.target.value as typeof jobFilter)}><option value="all">All</option><option value="processing">Processing</option><option value="failed">Failed</option></select></div>
          <div className="overflow-x-auto"><table className="w-full text-xs text-left"><thead className="text-zinc-400"><tr><th className="p-3">Job</th><th className="p-3">Owner</th><th className="p-3">Type</th><th className="p-3">Status</th><th className="p-3">Error</th><th className="p-3">Progress</th></tr></thead><tbody className="divide-y divide-white/10">{filteredJobs.map(j => <tr key={j.id}><td className="p-3 font-mono">{j.id}</td><td className="p-3 font-mono">{j.ownerId}</td><td className="p-3">{j.jobType}</td><td className="p-3">{j.status}</td><td className="p-3 text-red-300">{j.errorMessage || '—'}</td><td className="p-3">{j.progress}%</td></tr>)}</tbody></table></div>
        </section>
        <div className="grid lg:grid-cols-2 gap-6">
          <section className="p-5 rounded-xl border border-white/10 bg-[#11131C] space-y-3"><div className="flex justify-between"><h2 className="font-semibold text-white">Pricing plans</h2><button className="text-xs bg-indigo-600 px-3 py-2 rounded" onClick={() => void runAction({action:'savePlans',plans:data.plans},'Pricing plans saved to Neon.')}>Save plans</button></div>{data.plans.map((p,i)=><div key={p.id} className="grid grid-cols-4 gap-2 items-center text-xs"><span className="text-white">{p.name}</span><input className="min-w-0 bg-[#09090D] border border-white/10 p-2 rounded" type="number" value={p.monthlyPriceUsd} onChange={e=>setData(d=>({...d,plans:d.plans.map((x,n)=>n===i?{...x,monthlyPriceUsd:Number(e.target.value)}:x)}))}/><input className="min-w-0 bg-[#09090D] border border-white/10 p-2 rounded" type="number" value={p.annualPriceUsd} onChange={e=>setData(d=>({...d,plans:d.plans.map((x,n)=>n===i?{...x,annualPriceUsd:Number(e.target.value)}:x)}))}/><span className="text-zinc-400">USD / month</span></div>)}</section>
          <section className="p-5 rounded-xl border border-white/10 bg-[#11131C] space-y-3"><h2 className="font-semibold text-white">Platform settings</h2><label className="flex gap-2 text-xs"><input type="checkbox" checked={data.settings.maintenanceMode} onChange={e=>setData(d=>({...d,settings:{...d.settings,maintenanceMode:e.target.checked}}))}/>Maintenance mode</label><label className="flex gap-2 text-xs"><input type="checkbox" checked={data.settings.allowNewRegistrations} onChange={e=>setData(d=>({...d,settings:{...d.settings,allowNewRegistrations:e.target.checked}}))}/>Allow new registrations</label><div className="grid grid-cols-3 gap-2">{(['defaultTrialCredits','maxUploadMb','retentionDays'] as const).map(k=><label key={k} className="text-xs text-zinc-400">{k}<input type="number" className="w-full bg-[#09090D] border border-white/10 p-2 rounded text-white" value={data.settings[k]} onChange={e=>setData(d=>({...d,settings:{...d.settings,[k]:Number(e.target.value)}}))}/></label>)}</div><button className="bg-indigo-600 px-3 py-2 rounded text-xs" onClick={()=>void runAction({action:'saveSettings',settings:data.settings},'Platform settings saved to Neon.')}>Save settings</button></section>
        </div>
        <section className="p-5 rounded-xl border border-white/10 bg-[#11131C] space-y-3"><h2 className="font-semibold text-white">Safety reports</h2>{data.reports.length===0?<p className="text-xs text-zinc-400">No reports recorded.</p>:data.reports.map(r=><div key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 py-2 text-xs"><span className="text-zinc-200">{r.reason} · {r.status}</span><select value={r.status} className="bg-[#09090D] border border-white/10 p-2 rounded" onChange={e=>void runAction({action:'updateReportStatus',reportId:r.id,status:e.target.value},'Report updated.')}><option>open</option><option>reviewing</option><option>resolved</option><option>dismissed</option></select></div>)}</section>
      </div>
    </DashboardShell>
  );
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return <div className="p-5 rounded-xl border border-white/10 bg-[#11131C] space-y-1"><div className="flex items-center gap-2 text-xs text-zinc-400">{icon}{label}</div><p className="font-mono text-2xl text-white">{value}</p></div>;
}
