// Google Drive sync engine. Loaded with import() only when the user turns sync on (or it was on before).
//
// One cycle = read Drive file (skipped when its version is the one we wrote last) → merge per key
// (last write wins) → write remote winners into this browser → upload if Drive is missing something.
// Cycles run debounced after edits, throttled on focus, and never two at once (Web Locks across tabs).

import { K_META, K_ON, K_OVERWRITTEN, K_STATE, K_TOKEN, SCOPE } from './config';
import { createDrive, DriveError, type DriveApi, type RemoteFile } from './drive';
import * as storage from '@/widgets/shared/storage';
import { createGisTokens, TokenError, type Token, type TokenProvider } from './gis';
import { buildFile, hash, isSyncedKey, localSnapshot, merge, parseFile, stampAll, stampOne, type Meta, type Snapshot } from './merge';
import { Scheduler, browserTimers, type Timers } from './scheduler';
import type { SyncActions, SyncErrorCode, SyncStatus } from './types';

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export interface ToolStore {
  listKeys(): string[];
  read(k: string): string | null;
  applyExternal(k: string, raw: string): void;
  onKeyChange(fn: (k: string) => void): () => void;
}

type Target = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;

export interface EngineDeps {
  kv: KV;
  store: ToolStore;
  tokens: TokenProvider;
  fetchImpl?: typeof fetch;
  timers?: Timers;
  /** window-like target for focus / online / storage events (null in tests) */
  events?: Target | null;
  /** document-like target for visibilitychange */
  visibility?: Target | null;
  isVisible?: () => boolean;
  isOnline?: () => boolean;
  /** serialise cycles across tabs */
  lock?: <T>(fn: () => Promise<T>) => Promise<T>;
  debounceMs?: number;
  focusThrottleMs?: number;
}

const RETRY_MS = [15_000, 60_000, 300_000];
/** treat a token as expired a minute early */
const TOKEN_SLACK = 60_000;
const MAX_OVERWRITTEN_CHARS = 1_000_000;

function readJSON<T>(kv: KV, k: string, fallback: T): T {
  try {
    const raw = kv.getItem(k);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeJSON(kv: KV, k: string, v: unknown) {
  try {
    kv.setItem(k, JSON.stringify(v));
  } catch {
    /* quota: sync keeps working from memory */
  }
}

export class SyncEngine implements SyncActions {
  private status: SyncStatus;
  private readonly listeners = new Set<(s: SyncStatus) => void>();
  private readonly drive: DriveApi;
  private readonly timers: Timers;
  private readonly sched: Scheduler;
  private token: Token | null = null;
  private file: RemoteFile | null = null;
  /** what Drive holds at `file.version` (we wrote it or read it) */
  private remoteCache: { version: string; snap: Snapshot } | null = null;
  private attached: (() => void) | null = null;
  private request = 0;
  private retryTimer: unknown = null;
  private retries = 0;

  constructor(private readonly d: EngineDeps) {
    this.timers = d.timers ?? browserTimers;
    this.drive = createDrive(() => this.token?.access_token ?? '', d.fetchImpl);
    this.sched = new Scheduler(() => this.cycle(), { debounceMs: d.debounceMs ?? 2500, focusThrottleMs: d.focusThrottleMs ?? 20_000 }, this.timers);
    const saved = readJSON<{ lastSyncAt?: number; account?: string }>(d.kv, K_STATE, {});
    this.status = { state: this.isOn() ? 'reconnect' : 'off', lastSyncAt: saved.lastSyncAt, account: saved.account };
  }

  // ───────────── status
  getStatus = () => this.status;
  subscribe = (fn: (s: SyncStatus) => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  private set(patch: Partial<SyncStatus>) {
    this.status = { ...this.status, on: this.isOn(), pending: this.hasPending(), ...patch };
    if (this.status.state !== 'error') delete this.status.error;
    for (const fn of this.listeners) fn(this.status);
  }

  private isOn() {
    return this.d.kv.getItem(K_ON) === '1';
  }
  private validToken(): Token | null {
    if (!this.token) this.token = readJSON<Token | null>(this.d.kv, K_TOKEN, null);
    if (this.token && this.token.exp - TOKEN_SLACK > this.timers.now()) return this.token;
    return null;
  }
  private saveToken(t: Token | null) {
    this.token = t;
    if (t) writeJSON(this.d.kv, K_TOKEN, t);
    else this.d.kv.removeItem(K_TOKEN);
  }
  private readMeta(): Meta {
    return readJSON<Meta>(this.d.kv, K_META, {});
  }
  private hasPending(): boolean {
    const meta = this.readMeta();
    for (const k of this.d.store.listKeys()) {
      if (!isSyncedKey(k)) continue;
      const m = meta[k];
      const raw = this.d.store.read(k);
      if (!m || !m.s || (raw != null && m.h !== hash(raw))) return true;
    }
    return false;
  }

  // ───────────── lifecycle
  /** Sync was on before (page load / another tab connected): continue without any popup. */
  resume() {
    if (!this.isOn()) return this.set({ state: 'off' });
    // already running (pages call this on every mount): just a throttled pull, never disturb a connect in progress
    if (this.attached) return this.sched.focus();
    this.attach();
    if (this.validToken()) {
      this.set({ state: 'syncing' });
      void this.sched.now();
    } else {
      this.set({ state: 'reconnect' });
    }
  }

  preload() {
    return this.d.tokens.preload();
  }

  connect() {
    void this.authorize(this.status.account ? '' : 'select_account');
  }
  reconnect() {
    void this.authorize('');
  }
  cancel() {
    this.request++;
    this.set({ state: this.isOn() ? 'reconnect' : 'off' });
  }
  syncNow() {
    if (!this.validToken()) return this.set({ state: 'reconnect' });
    void this.sched.now();
  }
  retry() {
    if (!this.isOn()) return this.connect();
    if (!this.validToken()) return this.reconnect();
    this.syncNow();
  }

  /** Must run inside a click: GIS opens its popup synchronously from here. */
  private async authorize(prompt: '' | 'select_account', thenSync = true): Promise<boolean> {
    const id = ++this.request;
    const before = this.isOn() ? 'reconnect' : 'off';
    this.set({ state: 'connecting' });
    try {
      const t = await this.d.tokens.request({ prompt, hint: this.status.account });
      if (id !== this.request) return false;
      this.saveToken(t);
      this.d.kv.setItem(K_ON, '1');
      this.sched.start();
      this.attach();
      void this.drive
        .account()
        .then((account) => {
          if (!account) return;
          writeJSON(this.d.kv, K_STATE, { lastSyncAt: this.status.lastSyncAt, account });
          this.set({ account });
        })
        .catch(() => undefined);
      if (thenSync) await this.sched.now();
      return true;
    } catch (e) {
      if (id !== this.request) return false;
      const code = e instanceof TokenError ? e.code : 'unknown';
      if (code === 'closed') this.set({ state: before });
      else this.set({ state: 'error', error: code === 'popup' ? 'popup' : code === 'denied' ? 'denied' : 'unknown' });
      return false;
    }
  }

  async disconnect() {
    this.stopLocal();
    const t = this.token ?? readJSON<Token | null>(this.d.kv, K_TOKEN, null);
    this.saveToken(null);
    this.d.kv.removeItem(K_ON);
    writeJSON(this.d.kv, K_STATE, { lastSyncAt: undefined });
    this.set({ state: 'off', lastSyncAt: undefined, account: undefined });
    if (t) await this.d.tokens.revoke(t.access_token).catch(() => undefined);
  }

  async deleteRemote() {
    if (!this.validToken() && !(await this.authorize('', false))) return;
    this.sched.stop();
    this.set({ state: 'syncing' });
    try {
      await this.withLock(async () => {
        for (const f of await this.drive.find()) await this.drive.remove(f.id);
      });
      this.file = null;
      this.remoteCache = null;
      // nothing in this browser is "in Drive" any more
      const meta = this.readMeta();
      for (const m of Object.values(meta)) delete m.s;
      writeJSON(this.d.kv, K_META, meta);
      await this.disconnect();
    } catch (e) {
      this.sched.start();
      this.fail(e);
    }
  }

  /** stop listening (another tab disconnected, or before revoking) */
  private stopLocal() {
    this.request++;
    this.sched.stop();
    this.attached?.();
    this.attached = null;
    if (this.retryTimer != null) this.timers.clear(this.retryTimer);
    this.retryTimer = null;
    this.file = null;
    this.remoteCache = null;
  }

  private attach() {
    if (this.attached) return;
    this.sched.start();
    const offChange = this.d.store.onKeyChange((k) => this.noteChange(k));
    const ev = this.d.events;
    if (!ev) {
      this.attached = offChange;
      return;
    }
    const onFocus = () => {
      if (this.d.isVisible?.() !== false) this.sched.focus();
    };
    const onOnline = () => void this.sched.now();
    const onStorage = (e: StorageEvent) => {
      if (!e.key) return;
      if (isSyncedKey(e.key)) this.noteChange(e.key);
      else if (e.key === K_ON && e.newValue !== '1') {
        this.stopLocal();
        this.token = null;
        this.set({ state: 'off', account: undefined, lastSyncAt: undefined });
      } else if (e.key === K_TOKEN) {
        this.token = null;
        if (this.status.state === 'reconnect' && this.validToken()) void this.sched.now();
      } else if (e.key === K_STATE) {
        const s = readJSON<{ lastSyncAt?: number; account?: string }>(this.d.kv, K_STATE, {});
        if (this.status.state === 'synced' && s.lastSyncAt) this.set({ lastSyncAt: s.lastSyncAt, account: s.account });
      }
    };
    const vis = this.d.visibility;
    ev.addEventListener('focus', onFocus);
    vis?.addEventListener('visibilitychange', onFocus);
    ev.addEventListener('online', onOnline);
    ev.addEventListener('storage', onStorage as EventListener);
    this.attached = () => {
      offChange();
      ev.removeEventListener('focus', onFocus);
      vis?.removeEventListener('visibilitychange', onFocus);
      ev.removeEventListener('online', onOnline);
      ev.removeEventListener('storage', onStorage as EventListener);
    };
  }

  /** a tool key was written (this tab or another one) */
  private noteChange(k: string) {
    if (!isSyncedKey(k)) return;
    const raw = this.d.store.read(k);
    if (raw == null) return;
    const meta = this.readMeta();
    if (!stampOne(meta, k, raw, this.timers.now())) return;
    writeJSON(this.d.kv, K_META, meta);
    if (!this.status.pending) this.set({});
    this.sched.change();
  }

  private withLock<T>(fn: () => Promise<T>): Promise<T> {
    if (this.d.lock) return this.d.lock(fn);
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
    return locks ? (locks.request('deian-drive-sync', fn) as Promise<T>) : fn();
  }

  // ───────────── one sync cycle
  private async cycle() {
    if (!this.isOn()) return;
    if (this.d.isOnline?.() === false) return this.set({ state: 'error', error: 'offline' });
    if (!this.validToken()) return this.set({ state: 'reconnect' });
    if (this.status.state !== 'connecting') this.set({ state: 'syncing' });
    const id = this.request;
    try {
      await this.withLock(() => this.exchange());
      if (id !== this.request) return;
      this.retries = 0;
      const lastSyncAt = this.timers.now();
      writeJSON(this.d.kv, K_STATE, { lastSyncAt, account: this.status.account });
      this.set({ state: 'synced', lastSyncAt });
    } catch (e) {
      if (id === this.request) this.fail(e);
    }
  }

  private async exchange() {
    const { drive, d } = this;
    // 1. what Drive holds
    let file = this.file ?? (await drive.find())[0] ?? null;
    let remote: Snapshot = {};
    if (file) {
      try {
        file = await drive.meta(file.id);
      } catch (e) {
        if (!(e instanceof DriveError && e.notFound)) throw e;
        file = (await drive.find())[0] ?? null;
        this.remoteCache = null;
      }
      if (file) remote = this.remoteCache?.version === file.version ? this.remoteCache.snap : parseFile(await drive.download(file.id));
    }

    // 2. what this browser holds (read synchronously from here to the writes below)
    const values: Record<string, string> = {};
    for (const k of d.store.listKeys()) {
      const v = d.store.read(k);
      if (v != null && isSyncedKey(k)) values[k] = v;
    }
    const now = this.timers.now();
    const meta = stampAll(values, this.readMeta(), now);
    const r = merge(localSnapshot(values, meta), remote);

    // 3. remote winners into this browser (meta first, so the tools' echo writes are not seen as edits)
    for (const [k, v] of Object.entries(r.applyLocal)) meta[k] = { t: r.merged[k].t, h: hash(v), s: 1 };
    writeJSON(d.kv, K_META, meta);
    for (const [k, v] of Object.entries(r.applyLocal)) d.store.applyExternal(k, v);
    this.keepOverwritten(r.overwritten, now);

    // 4. upload what Drive is missing
    let inDrive = remote;
    if (r.push) {
      const body = buildFile(r.merged, now);
      if (file) {
        try {
          file = await drive.update(file.id, body);
        } catch (e) {
          if (!(e instanceof DriveError && e.notFound)) throw e;
          file = await drive.create(body);
        }
      } else {
        file = await drive.create(body);
      }
      inDrive = r.merged;
    }
    this.file = file;
    this.remoteCache = file ? { version: file.version, snap: inDrive } : null;

    // 5. mark what is now in Drive (re-read: the user may have typed during the upload)
    const after = this.readMeta();
    for (const [k, e] of Object.entries(inDrive)) {
      const cur = d.store.read(k);
      if (cur != null && hash(cur) === hash(e.v)) after[k] = { t: Math.max(after[k]?.t ?? 0, e.t), h: hash(e.v), s: 1 };
    }
    writeJSON(d.kv, K_META, after);
  }

  /** unsynced local values that lost to Drive, kept in localStorage as a safety copy */
  private keepOverwritten(values: Record<string, string>, now: number) {
    if (!Object.keys(values).length) return;
    const all = readJSON<Record<string, { v: string; at: number }>>(this.d.kv, K_OVERWRITTEN, {});
    for (const [k, v] of Object.entries(values)) all[k] = { v, at: now };
    const entries = Object.entries(all).sort((a, b) => b[1].at - a[1].at);
    let size = 0;
    const kept: typeof all = {};
    for (const [k, e] of entries) {
      size += e.v.length;
      if (size > MAX_OVERWRITTEN_CHARS) break;
      kept[k] = e;
    }
    writeJSON(this.d.kv, K_OVERWRITTEN, kept);
  }

  private fail(e: unknown) {
    if (e instanceof DriveError && e.unauthorized) {
      this.saveToken(null);
      return this.set({ state: 'reconnect' });
    }
    let error: SyncErrorCode = 'unknown';
    if (this.d.isOnline?.() === false) error = 'offline';
    else if (e instanceof DriveError) error = e.storageFull ? 'quota' : e.rateLimited || e.status >= 500 ? 'network' : 'unknown';
    else if (e instanceof TypeError) error = 'network';
    this.set({ state: 'error', error });
    // transient problems retry by themselves a few times; the "Retry" button is always there
    if ((error === 'network' || error === 'offline') && this.retries < RETRY_MS.length && this.retryTimer == null) {
      this.retryTimer = this.timers.set(() => {
        this.retryTimer = null;
        void this.sched.now();
      }, RETRY_MS[this.retries++]);
    }
  }
}

// ───────────── browser singleton
let engine: SyncEngine | null = null;

export function getEngine(clientId: string): SyncEngine {
  if (engine) return engine;
  engine = new SyncEngine({
    kv: localStorage,
    store: { listKeys: storage.listKeys, read: storage.readKey, applyExternal: storage.applyExternal, onKeyChange: storage.onKeyChange },
    tokens: createGisTokens(clientId, SCOPE),
    events: window,
    visibility: document,
    isVisible: () => document.visibilityState === 'visible',
    isOnline: () => navigator.onLine !== false,
  });
  return engine;
}
