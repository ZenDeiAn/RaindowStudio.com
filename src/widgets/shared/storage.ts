// Namespaced, versioned localStorage for tools: keys look like "deian:v1:<widget>:<key>".
import { useCallback, useEffect, useRef, useState } from 'react';

export const PREFIX = 'deian:v1:';
export const wkey = (widget: string, key: string) => `${PREFIX}${widget}:${key}`;

interface Envelope<T> {
  v: number;
  d: T;
}

function readRaw(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function writeRaw(k: string, v: string, silent = false) {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* quota / private mode: keep working in memory */
    return;
  }
  if (!silent) for (const fn of changeListeners) fn(k);
}

// ───────────── change notifications (used by the optional Google Drive sync)
type ChangeListener = (key: string) => void;
const changeListeners = new Set<ChangeListener>();
const externalListeners = new Map<string, Set<(raw: string | null) => void>>();

/** Called after any tool key is written in this tab (by usePersistentState or writeKey). */
export function onKeyChange(fn: ChangeListener): () => void {
  changeListeners.add(fn);
  return () => changeListeners.delete(fn);
}

/** Write a raw value coming from outside (e.g. Drive) and push it into mounted tools. Does not fire onKeyChange. */
export function applyExternal(k: string, raw: string) {
  writeRaw(k, raw, true);
  for (const fn of externalListeners.get(k) ?? []) fn(raw);
}

/** Delete a tool key from outside (sync switching accounts); mounted tools go back to their defaults. */
export function removeExternal(k: string) {
  try {
    localStorage.removeItem(k);
  } catch {
    /* ignore */
  }
  for (const fn of externalListeners.get(k) ?? []) fn(null);
}

/** Write a raw envelope string for a tool key (keeps sync informed). */
export function writeKey(k: string, raw: string) {
  writeRaw(k, raw);
}

/** Every tool key currently in localStorage. */
export function listKeys(): string[] {
  const out: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(PREFIX)) out.push(k);
    }
  } catch {
    /* ignore */
  }
  return out;
}
export const readKey = readRaw;

export interface PersistOptions<T> {
  /** bump when the stored shape changes, and provide `migrate` */
  version?: number;
  migrate?: (old: unknown, oldVersion: number) => T;
  /** old un-namespaced keys to import once (e.g. the previous site's "rs_notepad") */
  legacyKeys?: string[];
  legacyParse?: (raw: string) => T;
  /** delay writes (ms) — useful for text typed on every keystroke */
  debounceMs?: number;
}

function load<T>(k: string, initial: T, o: PersistOptions<T>): T {
  const version = o.version ?? 1;
  const raw = readRaw(k);
  if (raw != null) {
    try {
      const env = JSON.parse(raw) as Envelope<unknown>;
      if (env && typeof env === 'object' && 'v' in env) {
        if (env.v === version) return env.d as T;
        if (o.migrate) return o.migrate(env.d, env.v);
      }
    } catch {
      /* corrupted → fall through */
    }
  }
  for (const lk of o.legacyKeys ?? []) {
    const old = readRaw(lk);
    if (old != null) {
      try {
        return o.legacyParse ? o.legacyParse(old) : (JSON.parse(old) as T);
      } catch {
        /* ignore */
      }
    }
  }
  return initial;
}

/** useState that survives reloads and syncs across tabs. */
export function usePersistentState<T>(widget: string, key: string, initial: T, opts: PersistOptions<T> = {}) {
  const k = wkey(widget, key);
  const optsRef = useRef(opts);
  const initialRef = useRef(initial);
  const [value, setValue] = useState<T>(() => load(k, initial, opts));
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef(value);
  latest.current = value;

  const persist = useCallback(
    (v: T) => writeRaw(k, JSON.stringify({ v: optsRef.current.version ?? 1, d: v } satisfies Envelope<T>)),
    [k],
  );

  useEffect(() => {
    const ms = optsRef.current.debounceMs;
    if (!ms) {
      persist(value);
      return;
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => persist(value), ms);
  }, [value, persist]);

  // flush pending debounced write when leaving the page / unmounting
  useEffect(() => {
    const flush = () => {
      if (optsRef.current.debounceMs) persist(latest.current);
    };
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [persist]);

  // cross-tab sync + values pulled from Google Drive (null = the key was removed → back to the default)
  useEffect(() => {
    const take = (raw: string | null) => {
      if (raw == null) return setValue(initialRef.current);
      try {
        const env = JSON.parse(raw) as Envelope<T>;
        if (env.v === (optsRef.current.version ?? 1)) setValue(env.d);
      } catch {
        /* ignore */
      }
    };
    const on = (e: StorageEvent) => {
      if (e.key === k) take(e.newValue);
    };
    let set = externalListeners.get(k);
    if (!set) externalListeners.set(k, (set = new Set()));
    set.add(take);
    window.addEventListener('storage', on);
    return () => {
      window.removeEventListener('storage', on);
      set.delete(take);
    };
  }, [k]);

  return [value, setValue] as const;
}

/** Backup: every tool key (+ theme/lang prefs) as one JSON object. */
export function exportAll(): string {
  const out: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      if (k.startsWith(PREFIX)) out[k] = localStorage.getItem(k)!;
    }
  } catch {
    /* ignore */
  }
  return JSON.stringify({ app: 'deian-tools', exportedAt: new Date().toISOString(), data: out }, null, 2);
}

export function importAll(json: string): number {
  const parsed = JSON.parse(json) as { app?: string; data?: Record<string, string> };
  if (parsed.app !== 'deian-tools' || !parsed.data) throw new Error('not a backup file');
  let n = 0;
  for (const [k, v] of Object.entries(parsed.data)) {
    if (k.startsWith(PREFIX) && typeof v === 'string') {
      applyExternal(k, v);
      for (const fn of changeListeners) fn(k);
      n++;
    }
  }
  return n;
}
