import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw new Error('Supabase environment variables are missing.');
export const supabase = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });

export type CompatRef = { path: string; id?: string };
type Constraint = { kind: 'where'|'orderBy'|'limit'; field?: string; op?: string; value?: unknown; direction?: 'asc'|'desc'; count?: number };
type CompatQuery = { ref: CompatRef; constraints: Constraint[] };
const tables: Record<string,string> = { users:'profiles', subscriptions:'subscriptions', projects:'projects', media_assets:'media_assets', jobs:'jobs', usage_logs:'usage_logs', abuse_reports:'abuse_reports', plans:'pricing_plans', pricing_plans:'pricing_plans', platform_settings:'platform_settings', system_activity:'system_activity', contact_inquiries:'contact_inquiries', calls:'calls' };
const snake=(s:string)=>s.replace(/[A-Z]/g,c=>'_'+c.toLowerCase());
const camel=(s:string)=>s.replace(/_([a-z])/g,(_,c)=>c.toUpperCase());
const encode=(v:any):any=>Array.isArray(v)?v.map(encode):v&&typeof v==='object'&&!(v instanceof Date)?Object.fromEntries(Object.entries(v).map(([k,x])=>[snake(k),encode(x)])):v;
const decode=(v:any):any=>Array.isArray(v)?v.map(decode):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[camel(k),decode(x)])):v;
function tablePath(path:string){const p=path.split('/');return {table:tables[p[0]]||p[0],id:p[1],sub:p[2],parent:p[1]};}
function apply(q:any, constraints:Constraint[]){for(const c of constraints){if(c.kind==='where'&&c.field){const f=snake(c.field);q=c.op==='!='?q.neq(f,c.value):c.op==='in'?q.in(f,c.value as any[]):q.eq(f,c.value);}if(c.kind==='orderBy'&&c.field)q=q.order(snake(c.field),{ascending:c.direction!=='desc'});if(c.kind==='limit')q=q.limit(c.count||50);}return q;}
function normalizePath(ref:CompatRef){const x=tablePath(ref.path);if(x.sub==='callerCandidates'||x.sub==='calleeCandidates')return {...x,table:'call_ice_candidates',side:x.sub==='callerCandidates'?'caller':'callee'};return x;}
export const db={__supabase:true};
export function collection(_db:any,...parts:string[]):CompatRef{return {path:parts.join('/')};}
export function doc(parent:any,...parts:string[]):CompatRef{if(parent?.path){const path=[parent.path,...parts].filter(Boolean).join('/');return {path,id:parts[0]||crypto.randomUUID()};}return {path:parts.join('/'),id:parts.at(-1)};}
export function where(field:string,op:string,value:unknown):Constraint{return {kind:'where',field,op,value};}
export function orderBy(field:string,direction:'asc'|'desc'='asc'):Constraint{return {kind:'orderBy',field,direction};}
export function limit(count:number):Constraint{return {kind:'limit',count};}
export function query(ref:CompatRef,...constraints:Constraint[]):CompatQuery{return {ref,constraints};}
export function serverTimestamp(){return new Date().toISOString();}
export async function getDocs(input:CompatRef|CompatQuery){const q='ref'in input?input:{ref:input,constraints:[]};const x=normalizePath(q.ref);let req=supabase.from(x.table).select('*');if(x.id)req=req.eq('id',x.id);if(x.sub){req=req.eq('call_id',x.parent).eq('side',x.side);}req=apply(req,q.constraints);const {data,error}=await req;if(error)throw error;const rows=data||[];return {docs:rows.map((row:any)=>({id:row.id,data:()=>decode(row)})),empty:rows.length===0,size:rows.length};}
export async function getDoc(ref:CompatRef){const x=normalizePath(ref);let req=supabase.from(x.table).select('*').eq(x.sub?'call_id':'id',x.sub?x.parent:x.id||'');if(x.sub)req=req.eq('side',x.side);const {data,error}=await req.maybeSingle();if(error)throw error;return {id:x.id,exists:()=>!!data,data:()=>data?decode(data):undefined};}
export async function setDoc(ref:CompatRef,data:any,options?:{merge?:boolean}){const x=normalizePath(ref);let payload=encode(data);if(x.sub){payload={...payload,call_id:x.parent,side:x.side};}if(x.id&&!payload.id)payload.id=x.id;if(options?.merge){const {error}=await supabase.from(x.table).upsert(payload);if(error)throw error;}else{const {error}=await supabase.from(x.table).insert(payload);if(error)throw error;}}
export async function updateDoc(ref:CompatRef,data:any){const x=normalizePath(ref);const {error}=await supabase.from(x.table).update(encode(data)).eq(x.sub?'call_id':'id',x.sub?x.parent:x.id||'');if(error)throw error;}
export async function deleteDoc(ref:CompatRef){const x=normalizePath(ref);let req=supabase.from(x.table).delete().eq(x.sub?'call_id':'id',x.sub?x.parent:x.id||'');if(x.sub)req=req.eq('side',x.side);const {error}=await req;if(error)throw error;}
export async function addDoc(ref:CompatRef,data:any){const x=normalizePath(ref);const payload=encode(data);if(x.sub){payload.call_id=x.parent;payload.side=x.side;}const {data:row,error}=await supabase.from(x.table).insert(payload).select('id').single();if(error)throw error;return {id:row.id};}
export function onSnapshot(input:CompatRef|CompatQuery,next:(value:any)=>void,error?:(err:Error)=>void){let stopped=false;const load=async()=>{try{const value=await getDocs(input);if(!stopped)next(value);}catch(e){if(!stopped)error?.(e as Error);}};void load();const channel=supabase.channel('compat-'+Math.random()).on('postgres_changes',{event:'*',schema:'public',table:normalizePath('ref'in input?input.ref:input).table},()=>void load()).subscribe();return ()=>{stopped=true;void supabase.removeChannel(channel);};}
