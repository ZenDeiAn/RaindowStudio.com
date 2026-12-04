// Pure merge logic for Google Drive sync (unit-tested in merge.test.ts).
//
// Every tool key ("deian:v1:<widget>:<key>") is synced as its raw localStorage string plus a timestamp `t`.
// Conflicts are resolved per key, last write wins. Timestamps live in a small side map ("meta") in
// localStorage, next to a hash of the value they belong to, so a change is detected even when it
// happened while sync was not running.

export const PREFIX = 'deian:v1:';
export const APP = 'deian-tools';
export const FORMAT = 1;

/** Per-browser markers that must not travel between devices. */
const LOCAL_ONLY = new Set(['deian:v1:focus-timer:lastDone']);
export const isSyncedKey = (k: string) => k.startsWith(PREFIX) && !LOCAL_ONLY.has(k);

export interface Entry {
  /** raw localStorage value (the versioned envelope JSON) */
  v: string;
  /** ms epoch of the last edit; 0 = age unknown (existed before sync was first turned on) */
  t: number;
}
export type Snapshot = Record<string, Entry>;
export interface LocalEntry extends Entry {
  /** edited since it was last known to be in Drive */
  dirty: boolean;
}

export interface MetaRec {
  t: number;
  /** hash of the value `t` belongs to */
  h: string;
  /** 1 = this exact value is in Drive */
  s?: 1;
}
export type Meta = Record<string, MetaRec>;

/** FNV-1a (32 bit) + length — only used to notice that a value changed. */
export function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${(h >>> 0).toString(36)}.${s.length.toString(36)}`;
}

/**
 * Record one key's current value in `meta` (mutates). A key seen for the first time gets t = 0, so
 * defaults a tool writes when it first opens never beat real data from another device; a changed
 * value gets t = now. Returns true when the key became dirty.
 */
export function stampOne(meta: Meta, key: string, raw: string, now: number): boolean {
  const h = hash(raw);
  const m = meta[key];
  if (m && m.h === h) return false;
  meta[key] = { t: m ? now : 0, h };
  return true;
}

/** Stamp every current value, drop meta for keys that no longer exist. Returns a new meta. */
export function stampAll(values: Record<string, string>, meta: Meta, now: number): Meta {
  const out: Meta = {};
  for (const [k, raw] of Object.entries(values)) {
    if (!isSyncedKey(k)) continue;
    if (meta[k]) out[k] = { ...meta[k] };
    stampOne(out, k, raw, now);
  }
  return out;
}

export function localSnapshot(values: Record<string, string>, meta: Meta): Record<string, LocalEntry> {
  const out: Record<string, LocalEntry> = {};
  for (const [k, v] of Object.entries(values)) {
    if (!isSyncedKey(k)) continue;
    const m = meta[k];
    const fresh = m && m.h === hash(v);
    out[k] = { v, t: fresh ? m.t : 0, dirty: !(fresh && m.s) };
  }
  return out;
}

export interface MergeResult {
  /** what Drive should hold afterwards */
  merged: Snapshot;
  /** remote values to write into this browser */
  applyLocal: Record<string, string>;
  /** unsynced local values that lost to a newer remote value (kept as a safety copy) */
  overwritten: Record<string, string>;
  /** Drive is missing something this browser has */
  push: boolean;
}

/** Per-key last-write-wins. Ties go to Drive, which keeps every device converging on one copy. */
export function merge(local: Record<string, LocalEntry>, remote: Snapshot): MergeResult {
  const merged: Snapshot = {};
  const applyLocal: Record<string, string> = {};
  const overwritten: Record<string, string> = {};
  let push = false;
  for (const k of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const L = local[k];
    const R = remote[k];
    if (L && !R) {
      merged[k] = { v: L.v, t: L.t };
      push = true;
    } else if (R && !L) {
      merged[k] = { v: R.v, t: R.t };
      applyLocal[k] = R.v;
    } else if (L && R) {
      if (L.v === R.v) {
        merged[k] = { v: R.v, t: Math.max(L.t, R.t) };
      } else if (L.t > R.t) {
        merged[k] = { v: L.v, t: L.t };
        push = true;
      } else {
        merged[k] = { v: R.v, t: R.t };
        applyLocal[k] = R.v;
        if (L.dirty) overwritten[k] = L.v;
      }
    }
  }
  return { merged, applyLocal, overwritten, push };
}

export interface DriveFile {
  app: typeof APP;
  format: number;
  updatedAt: string;
  entries: Snapshot;
}

export function buildFile(entries: Snapshot, now: number): string {
  const sorted: Snapshot = {};
  for (const k of Object.keys(entries).sort()) sorted[k] = entries[k];
  return JSON.stringify({ app: APP, format: FORMAT, updatedAt: new Date(now).toISOString(), entries: sorted } satisfies DriveFile);
}

/** Parse the Drive file. Only well-formed tool keys survive, so a damaged file can't write other keys. */
export function parseFile(text: string): Snapshot {
  if (!text.trim()) return {};
  const f = JSON.parse(text) as Partial<DriveFile>;
  if (!f || f.app !== APP || typeof f.entries !== 'object' || !f.entries) throw new Error('not a deian-tools sync file');
  if (typeof f.format === 'number' && f.format > FORMAT) throw new Error('sync file is from a newer version of the site');
  const out: Snapshot = {};
  for (const [k, e] of Object.entries(f.entries)) {
    if (isSyncedKey(k) && e && typeof e.v === 'string' && typeof e.t === 'number' && Number.isFinite(e.t)) out[k] = { v: e.v, t: e.t };
  }
  return out;
}
