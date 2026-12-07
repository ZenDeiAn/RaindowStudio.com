// Test helpers for the sync modules (imported by *.test.ts only).
import type { Timers } from './scheduler';

export function manualTimers(start = 1_000_000) {
  let now = start;
  let seq = 0;
  const pending = new Map<number, { at: number; fn: () => void }>();
  const timers: Timers = {
    now: () => now,
    set: (fn, ms) => {
      pending.set(++seq, { at: now + ms, fn });
      return seq;
    },
    clear: (h) => void pending.delete(h as number),
  };
  /** advance the clock, firing due timers in order */
  const advance = async (ms: number) => {
    const end = now + ms;
    for (;;) {
      const next = [...pending.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      pending.delete(next[0]);
      now = next[1].at;
      next[1].fn();
      await flush();
    }
    now = end;
    await flush();
  };
  return { timers, advance, pending, setNow: (t: number) => (now = t) };
}

export const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

/** In-memory Drive REST v3 (appDataFolder only), served through a fake fetch. */
export function fakeDrive(validTokens: Set<string>, user: { permissionId?: string; emailAddress?: string } = { permissionId: 'u-me', emailAddress: 'me@example.com' }) {
  const files = new Map<string, { name: string; content: string; version: number; modified: number }>();
  const calls: string[] = [];
  let seq = 0;
  let clock = 0;
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const err = (status: number, reason = 'x') => json({ error: { code: status, message: reason, errors: [{ reason }] } }, status);
  const meta = (id: string) => {
    const f = files.get(id)!;
    return { id, version: String(f.version), modifiedTime: new Date(f.modified).toISOString() };
  };

  const fetchImpl = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const method = (init.method ?? 'GET').toUpperCase();
    calls.push(`${method} ${url.pathname}${url.searchParams.has('alt') ? '?alt=media' : ''}`);
    const auth = new Headers(init.headers).get('Authorization') ?? '';
    if (!validTokens.has(auth.replace('Bearer ', ''))) return err(401, 'authError');
    const parts = url.pathname.split('/').filter(Boolean);
    if (url.pathname === '/drive/v3/about') return json({ user });
    if (url.pathname === '/drive/v3/files' && method === 'GET') {
      if (url.searchParams.get('spaces') !== 'appDataFolder') return err(400, 'badSpace');
      const list = [...files.keys()].map(meta).sort((a, b) => b.modifiedTime.localeCompare(a.modifiedTime));
      return json({ files: list });
    }
    if (url.pathname === '/upload/drive/v3/files' && method === 'POST') {
      if (url.searchParams.get('uploadType') !== 'multipart') return err(400, 'badUpload');
      const body = String(init.body);
      const chunks = body.split(/--deian-[a-z0-9]+/).map((c) => c.split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/, ''));
      const metadata = JSON.parse(chunks[1]) as { name: string; parents: string[] };
      if (metadata.parents[0] !== 'appDataFolder') return err(400, 'notAppData');
      const id = `f${++seq}`;
      files.set(id, { name: metadata.name, content: chunks[2], version: 1, modified: ++clock });
      return json(meta(id));
    }
    const id = parts[parts.length - 1];
    const f = files.get(id);
    if (!f) return err(404, 'notFound');
    if (parts[0] === 'upload' && method === 'PATCH') {
      f.content = String(init.body);
      f.version++;
      f.modified = ++clock;
      return json(meta(id));
    }
    if (method === 'DELETE') {
      files.delete(id);
      return new Response(null, { status: 204 });
    }
    if (url.searchParams.get('alt') === 'media') return new Response(f.content, { status: 200 });
    return json(meta(id));
  }) as typeof fetch;

  return {
    fetchImpl,
    files,
    calls,
    /** what is in Drive, decoded */
    entries(): Record<string, { v: string; t: number }> {
      const f = [...files.values()][0];
      return f ? (JSON.parse(f.content) as { entries: Record<string, { v: string; t: number }> }).entries : {};
    },
    /** another device writes the file directly */
    put(entries: Record<string, { v: string; t: number }>) {
      const f = [...files.values()][0];
      const content = JSON.stringify({ app: 'deian-tools', format: 1, updatedAt: '', entries });
      if (f) {
        f.content = content;
        f.version++;
        f.modified = ++clock;
      } else files.set(`f${++seq}`, { name: 'deian-tools.json', content, version: 1, modified: ++clock });
    },
  };
}

/** One browser: a localStorage stand-in plus the tool-store hooks the engine uses. */
export function fakeBrowser() {
  const data = new Map<string, string>();
  const changeFns = new Set<(k: string) => void>();
  const external: [string, string][] = [];
  const kv = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
  return {
    data,
    kv,
    external,
    store: {
      listKeys: () => [...data.keys()].filter((k) => k.startsWith('deian:v1:')),
      read: (k: string) => data.get(k) ?? null,
      applyExternal: (k: string, raw: string) => {
        data.set(k, raw);
        external.push([k, raw]);
      },
      remove: (k: string) => void data.delete(k),
      onKeyChange: (fn: (k: string) => void) => {
        changeFns.add(fn);
        return () => void changeFns.delete(fn);
      },
    },
    /** a tool writes a value (like usePersistentState does) */
    write(key: string, d: unknown) {
      const k = `deian:v1:${key}`;
      data.set(k, JSON.stringify({ v: 1, d }));
      for (const fn of changeFns) fn(k);
    },
    read(key: string): unknown {
      const raw = data.get(`deian:v1:${key}`);
      return raw == null ? undefined : (JSON.parse(raw) as { d: unknown }).d;
    },
  };
}
