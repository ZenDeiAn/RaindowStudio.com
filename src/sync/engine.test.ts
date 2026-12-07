import { describe, expect, it } from 'vitest';
import { K_META, K_ON, K_OVERWRITTEN, K_OWNER, K_PROFILE, K_TOKEN } from './config';
import { SyncEngine } from './engine';
import { TokenError, type TokenProvider } from './gis';
import type { Meta } from './merge';
import { fakeBrowser, fakeDrive, manualTimers } from './test-utils';

/** yield to real macrotasks until `cond` holds (engine timers are manual, fetch/Response are real promises) */
async function until(cond: () => boolean, what = 'condition') {
  for (let i = 0; i < 200; i++) {
    if (cond()) return;
    await new Promise((r) => setTimeout(r, 0));
  }
  throw new Error(`timed out waiting for ${what}`);
}
const settle = () => new Promise((r) => setTimeout(r, 5));

function setup() {
  const valid = new Set<string>();
  const drive = fakeDrive(valid);
  const t = manualTimers(Date.UTC(2026, 11, 4, 9));
  let n = 0;
  const requests: { prompt: string; hint?: string }[] = [];
  const revoked: string[] = [];
  let popup: 'ok' | 'closed' | 'blocked' = 'ok';
  const tokens: TokenProvider = {
    preload: async () => undefined,
    request: async (o) => {
      requests.push(o);
      if (popup === 'closed') throw new TokenError('closed');
      if (popup === 'blocked') throw new TokenError('popup');
      const access_token = `tok${++n}`;
      valid.add(access_token);
      return { access_token, exp: t.timers.now() + 3600_000 };
    },
    revoke: async (tok) => {
      valid.delete(tok);
      revoked.push(tok);
    },
  };
  const device = () => {
    const b = fakeBrowser();
    const e = new SyncEngine({ kv: b.kv, store: b.store, tokens, fetchImpl: drive.fetchImpl, timers: t.timers, events: null, lock: (fn) => fn() });
    return { b, e, synced: () => until(() => e.getStatus().state === 'synced', 'synced') };
  };
  return { drive, t, valid, requests, revoked, device, setPopup: (p: typeof popup) => (popup = p) };
}

describe('SyncEngine', () => {
  it('first connect creates the appDataFolder file with all tool data', async () => {
    const s = setup();
    const A = s.device();
    A.b.write('notes:notes', [{ id: 1, text: 'hello' }]);
    A.b.write('todo:items', []);
    A.b.kv.setItem('theme', 'dark'); // not a tool key
    A.e.connect();
    expect(A.e.getStatus().state).toBe('connecting');
    await A.synced();
    expect(s.requests).toEqual([{ prompt: 'select_account', hint: undefined }]);
    expect(s.drive.files.size).toBe(1);
    expect([...s.drive.files.values()][0].name).toBe('deian-tools.json');
    expect(Object.keys(s.drive.entries()).sort()).toEqual(['deian:v1:notes:notes', 'deian:v1:todo:items']);
    expect(A.b.kv.getItem(K_ON)).toBe('1');
    expect(A.e.getStatus()).toMatchObject({ state: 'synced', on: true, pending: false });
    const meta = JSON.parse(A.b.kv.getItem(K_META)!) as Meta;
    expect(Object.values(meta).every((m) => m.s === 1)).toBe(true);
  });

  it('a second device pulls and merges without wiping either side', async () => {
    const s = setup();
    const A = s.device();
    A.b.write('notes:notes', ['from A']);
    A.e.connect();
    await A.synced();

    const B = s.device();
    B.b.write('notes:notes', ['old local B']); // never synced, age unknown → Drive wins, kept aside
    B.b.write('picker:items', ['only on B']);
    B.e.connect();
    await B.synced();
    expect(B.b.read('notes:notes')).toEqual(['from A']);
    expect(B.b.external).toEqual([['deian:v1:notes:notes', JSON.stringify({ v: 1, d: ['from A'] })]]);
    expect(JSON.parse(B.b.kv.getItem(K_OVERWRITTEN)!)['deian:v1:notes:notes'].v).toContain('old local B');
    expect(Object.keys(s.drive.entries()).sort()).toEqual(['deian:v1:notes:notes', 'deian:v1:picker:items']);
  });

  it('pushes edits after the debounce, and only downloads when Drive changed', async () => {
    const s = setup();
    const A = s.device();
    A.b.write('notes:notes', ['v1']);
    A.e.connect();
    await A.synced();
    s.drive.calls.length = 0;

    s.t.setNow(s.t.timers.now() + 60_000);
    A.b.write('notes:notes', ['v2']);
    expect(A.e.getStatus().pending).toBe(true);
    await s.t.advance(2000);
    expect(s.drive.calls).toEqual([]);
    await s.t.advance(600);
    await A.synced();
    await settle();
    expect(JSON.parse(s.drive.entries()['deian:v1:notes:notes'].v).d).toEqual(['v2']);
    // metadata check + upload; no list, no download: Drive still held what we wrote last
    expect(s.drive.calls).toEqual(['GET /drive/v3/files/f1', 'PATCH /upload/drive/v3/files/f1']);
    expect(A.e.getStatus().pending).toBe(false);
  });

  it('newer edits from another device win per key', async () => {
    const s = setup();
    const A = s.device();
    A.b.write('notes:notes', ['A1']);
    A.b.write('todo:items', ['task']);
    A.e.connect();
    await A.synced();

    const later = s.t.timers.now() + 120_000;
    const entries = s.drive.entries();
    entries['deian:v1:notes:notes'] = { v: JSON.stringify({ v: 1, d: ['B edit'] }), t: later };
    s.drive.put(entries);
    s.t.setNow(later + 1000);
    A.e.syncNow();
    await until(() => A.b.read('notes:notes') !== undefined && (A.b.read('notes:notes') as string[])[0] === 'B edit', 'pull');
    expect(A.b.read('todo:items')).toEqual(['task']);
  });

  it('a local edit newer than Drive is not overwritten by a pull', async () => {
    const s = setup();
    const A = s.device();
    A.b.write('notes:notes', ['A1']);
    A.e.connect();
    await A.synced();
    const entries = s.drive.entries();
    entries['deian:v1:notes:notes'] = { v: JSON.stringify({ v: 1, d: ['older remote'] }), t: s.t.timers.now() + 10 };
    s.drive.put(entries);
    s.t.setNow(s.t.timers.now() + 60_000);
    A.b.write('notes:notes', ['A2 newest']);
    A.e.syncNow();
    await until(() => JSON.parse(s.drive.entries()['deian:v1:notes:notes'].v).d[0] === 'A2 newest', 'push');
    expect(A.b.read('notes:notes')).toEqual(['A2 newest']);
  });

  it('expired token → "reconnect", never a popup on its own; reconnect resumes', async () => {
    const s = setup();
    const A = s.device();
    A.b.write('notes:notes', ['x']);
    A.e.connect();
    await A.synced();
    s.valid.clear(); // Google says 401
    s.t.setNow(s.t.timers.now() + 30_000);
    A.b.write('notes:notes', ['y']);
    await s.t.advance(3000);
    await until(() => A.e.getStatus().state === 'reconnect', 'reconnect');
    expect(A.b.kv.getItem(K_TOKEN)).toBeNull();
    expect(s.requests).toHaveLength(1);
    // more edits and focus pulls still never ask Google by themselves
    A.b.write('notes:notes', ['z']);
    await s.t.advance(30_000);
    expect(s.requests).toHaveLength(1);
    expect(A.e.getStatus()).toMatchObject({ state: 'reconnect', pending: true });

    A.e.reconnect();
    await A.synced();
    expect(s.requests[1].prompt).toBe('');
    expect(s.requests[1].hint).toBe('me@example.com');
    expect(JSON.parse(s.drive.entries()['deian:v1:notes:notes'].v).d).toEqual(['z']);
  });

  it('resume() after a reload uses the stored token, or waits for a click', async () => {
    const s = setup();
    const A = s.device();
    A.b.write('notes:notes', ['x']);
    A.e.connect();
    await A.synced();

    // same browser storage, fresh engine (page reload); it must never ask Google for a token by itself
    const noPopup: TokenProvider = {
      preload: async () => undefined,
      request: async () => {
        throw new Error('no popup expected');
      },
      revoke: async () => undefined,
    };
    const reload = () => new SyncEngine({ kv: A.b.kv, store: A.b.store, tokens: noPopup, fetchImpl: s.drive.fetchImpl, timers: s.t.timers, events: null, lock: (fn) => fn() });
    const A2 = reload();
    A2.resume();
    await until(() => A2.getStatus().state === 'synced', 'resume synced');

    s.t.setNow(s.t.timers.now() + 2 * 3600_000); // token expired meanwhile
    const A3 = reload();
    A3.resume();
    expect(A3.getStatus().state).toBe('reconnect');
  });

  it('closing the Google popup goes back to off; a blocked popup shows an error', async () => {
    const s = setup();
    const A = s.device();
    s.setPopup('closed');
    A.e.connect();
    await until(() => A.e.getStatus().state === 'off', 'off');
    expect(A.b.kv.getItem(K_ON)).toBeNull();
    s.setPopup('blocked');
    A.e.connect();
    await until(() => A.e.getStatus().state === 'error', 'error');
    expect(A.e.getStatus().error).toBe('popup');
    expect(s.drive.calls).toEqual([]);
  });

  it('disconnect revokes and stops; the data is kept for this account only, and the Drive file stays', async () => {
    const s = setup();
    const A = s.device();
    A.b.write('notes:notes', ['keep me']);
    A.e.connect();
    await A.synced();
    await A.e.disconnect();
    expect(s.revoked).toEqual(['tok1']);
    expect(A.e.getStatus().state).toBe('off');
    expect(A.b.kv.getItem(K_ON)).toBeNull();
    expect(A.b.kv.getItem(K_TOKEN)).toBeNull();
    // put away for this account, so the next person in this browser starts empty
    expect(A.b.read('notes:notes')).toBeUndefined();
    expect(A.b.kv.getItem(K_OWNER)).toBeNull();
    expect(JSON.parse(A.b.kv.getItem(K_PROFILE + 'u-me')!)).toMatchObject({ label: 'me@example.com', keys: { 'deian:v1:notes:notes': JSON.stringify({ v: 1, d: ['keep me'] }) } });
    expect(s.drive.files.size).toBe(1);
    s.drive.calls.length = 0;
    A.b.write('notes:notes', ['after']);
    await s.t.advance(10_000);
    expect(s.drive.calls).toEqual([]);
  });

  it('delete Drive copy removes the file, then turns sync off', async () => {
    const s = setup();
    const A = s.device();
    A.b.write('notes:notes', ['keep me']);
    A.e.connect();
    await A.synced();
    await A.e.deleteRemote();
    expect(s.drive.files.size).toBe(0);
    expect(A.e.getStatus().state).toBe('off');
    expect(A.b.read('notes:notes')).toEqual(['keep me']); // stays here, no longer tied to the account
    expect(A.b.kv.getItem(K_OWNER)).toBeNull();
    expect(A.b.kv.getItem(K_PROFILE + 'u-me')).toBeNull();
    expect(s.revoked).toHaveLength(1);
  });

  it('a Drive file it does not understand is left alone', async () => {
    const s = setup();
    s.drive.put({});
    const f = [...s.drive.files.values()][0];
    f.content = JSON.stringify({ app: 'deian-tools', format: 99, entries: {} });
    const A = s.device();
    A.b.write('notes:notes', ['x']);
    A.e.connect();
    await until(() => A.e.getStatus().state === 'error', 'error');
    expect(f.content).toContain('"format":99');
  });
});
