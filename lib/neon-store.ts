'use client';

type Constraint = { kind: 'where'; field: string; op: string; value: unknown } | { kind: 'limit'; count: number } | { kind: 'orderBy'; field: string; direction: 'asc' | 'desc' };
type Ref = { path: string[]; constraints?: Constraint[]; refType: 'collection' | 'document' };
type SnapshotDoc<T = Record<string, unknown>> = { id: string; data: () => T };
const API = '/api/store';
export const db = Object.freeze({ provider: 'neon' });

function makeId() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID().replace(/-/g, '') : Math.random().toString(36).slice(2);
}
export function collection(_db: unknown, ...path: string[]): Ref {
  return { path, constraints: [], refType: 'collection' };
}
export function doc(_dbOrCollection: unknown, ...path: string[]): Ref {
  if (_dbOrCollection && typeof _dbOrCollection === 'object' && 'refType' in _dbOrCollection && (_dbOrCollection as Ref).refType === 'collection' && path.length === 0) {
    const parent = _dbOrCollection as Ref;
    return { path: [...parent.path, makeId()], refType: 'document' };
  }
  return { path, refType: 'document' };
}
export function where(field: string, op: string, value: unknown): Constraint {
  return { kind: 'where', field, op, value };
}
export function limit(count: number): Constraint { return { kind: 'limit', count }; }
export function orderBy(field: string, direction: 'asc' | 'desc' = 'asc'): Constraint { return { kind: 'orderBy', field, direction }; }
export function query(ref: Ref, ...constraints: Constraint[]): Ref {
  return { ...ref, constraints: [...(ref.constraints || []), ...constraints] };
}
export function serverTimestamp(): Date { return new Date(); }

async function request<T>(payload: Record<string, unknown>): Promise<T> {
  const response = await fetch(API, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Neon data request failed.');
  return result as T;
}
function toSnapshot(row: Record<string, unknown>): SnapshotDoc {
  return { id: String(row.id ?? row.uid ?? ''), data: () => row };
}
export async function getDocs(ref: Ref) {
  const result = await request<{ rows: Record<string, unknown>[] }>({ op: 'list', path: ref.path, constraints: ref.constraints || [] });
  const docs = result.rows.map(toSnapshot);
  return { docs, empty: docs.length === 0, size: docs.length };
}
export async function getDoc(ref: Ref) {
  const result = await request<{ row: Record<string, unknown> | null }>({ op: 'get', path: ref.path });
  const row = result.row;
  return { id: ref.path[ref.path.length - 1], exists: () => Boolean(row), data: () => row || undefined };
}
export async function setDoc(ref: Ref, data: Record<string, unknown>, options?: { merge?: boolean }) {
  await request({ op: 'set', path: ref.path, data, merge: Boolean(options?.merge) });
}
export async function updateDoc(ref: Ref, data: Record<string, unknown>) {
  await request({ op: 'update', path: ref.path, data });
}
export async function deleteDoc(ref: Ref) {
  await request({ op: 'delete', path: ref.path });
}
export async function addDoc(ref: Ref, data: Record<string, unknown>) {
  const id = makeId();
  await request({ op: 'set', path: [...ref.path, id], data: { ...data, id } });
  return { id };
}

export function onSnapshot(ref: Ref, next: (snapshot: any) => void, error?: (error: Error) => void) {
  let active = true;
  let timer: ReturnType<typeof setInterval> | undefined;
  let previous = new Map<string, string>();
  const poll = async () => {
    try {
      if (!active) return;
      if (ref.refType === 'document') {
        const snap = await getDoc(ref);
        if (active) next(snap);
        return;
      }
      const snap = await getDocs(ref);
      const changes: Array<{ type: 'added' | 'modified'; doc: SnapshotDoc }> = [];
      const current = new Map<string, string>();
      for (const item of snap.docs) {
        const serialized = JSON.stringify(item.data());
        current.set(item.id, serialized);
        if (!previous.has(item.id)) changes.push({ type: 'added', doc: item });
        else if (previous.get(item.id) !== serialized) changes.push({ type: 'modified', doc: item });
      }
      previous = current;
      if (active) next({ ...snap, docChanges: () => changes });
    } catch (cause) {
      if (active) error?.(cause instanceof Error ? cause : new Error('Live data polling failed.'));
    }
  };
  void poll();
  timer = setInterval(() => void poll(), 1500);
  return () => { active = false; if (timer) clearInterval(timer); };
}

export enum OperationType { LIST = 'list', READ = 'read', WRITE = 'write', UPDATE = 'update', DELETE = 'delete' }
export function handleFirestoreError(error: unknown, _operation: OperationType, path: string): never {
  console.error('Neon data operation failed:', path, error);
  throw error instanceof Error ? error : new Error('Unable to access application data.');
}
