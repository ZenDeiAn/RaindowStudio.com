// Several Google accounts in one browser: each account's tool data is its own local cache.
import { describe, expect, it } from 'vitest';
import { K_OWNER, K_PROFILE } from './config';
import { SyncEngine } from './engine';
import type { TokenProvider } from './gis';
import { fakeBrowser, fakeDrive, manualTimers } from './test-utils';

async function until(cond: () => boolean, what = 'condition') {
  for (let i = 0; i < 200; i++) {
    if (cond()) return;
    await new Promise((r) => setTimeout(r, 0));
  }
  throw new Error(`timed out waiting for ${what}`);
}

type Who = 'a' | 'b';

function setup() {
  const valid = new Set<string>();
  const drives = {
    a: fakeDrive(valid, { permissionId: 'u-a', emailAddress: 'a@example.com' }),
    b: fakeDrive(valid, { permissionId: 'u-b', emailAddress: 'b@example.com' }),
  };
  const tokenOwner = new Map<string, Who>();
  // one fetch, routed to the Drive of whoever the token belongs to
  const fetchImpl = ((input: RequestInfo | URL, init: RequestInit = {}) => {
    const tok = (new Headers(init.headers).get('Authorization') ?? '').replace('Bearer ', '');
    return drives[tokenOwner.get(tok) ?? 'a'].fetchImpl(input, init);
  }) as typeof fetch;
  const t = manualTimers(Date.UTC(2026, 11, 4, 9));
  let n = 0;
  let pick: Who = 'a';
  const tokens: TokenProvider = {
    preload: async () => undefined,
    request: async () => {
      const access_token = `tok${++n}`;
      valid.add(access_token);
      tokenOwner.set(access_token, pick);
      return { access_token, exp: t.timers.now() + 3600_000 };
    },
    revoke: async (tok) => void valid.delete(tok),
  };
  const b = fakeBrowser();
  const e = new SyncEngine({ kv: b.kv, store: b.store, tokens, fetchImpl, timers: t.timers, events: null, lock: (fn) => fn() });
  const connectAs = async (who: Who) => {
    pick = who;
    e.connect();
    await until(() => e.getStatus().state === 'synced', `synced as ${who}`);
  };
  return { drives, t, b, e, connectAs, pick: (w: Who) => (pick = w) };
}

describe('one local cache per Google account', () => {
  it('the next account starts empty, and each account gets its own data back', async () => {
    const s = setup();
    s.b.write('notes:notes', ['A private']);
    await s.connectAs('a');
    expect(s.drives.a.entries()['deian:v1:notes:notes']).toBeDefined();
    await s.e.disconnect();
    expect(s.b.read('notes:notes')).toBeUndefined();

    // someone else signs in on the same browser
    await s.connectAs('b');
    expect(s.e.getStatus().account).toBe('b@example.com');
    expect(s.b.read('notes:notes')).toBeUndefined();
    expect(Object.keys(s.drives.b.entries())).toEqual([]);
    s.b.write('notes:notes', ['B private']);
    await s.t.advance(3000);
    await until(() => s.drives.b.entries()['deian:v1:notes:notes']?.v.includes('B private') ?? false, 'B pushed');
    await s.e.disconnect();

    // A comes back: restored from this browser at once, A's Drive never saw B's data
    await s.connectAs('a');
    expect(s.b.read('notes:notes')).toEqual(['A private']);
    expect(JSON.stringify(s.drives.a.entries())).not.toContain('B private');
    expect(s.b.kv.getItem(K_OWNER)).toBe('u-a');
    expect(s.b.kv.getItem(K_PROFILE + 'u-a')).toBeNull(); // live again, not cached twice
    expect(s.b.kv.getItem(K_PROFILE + 'u-b')).toContain('B private');
  });

  it('picking another account in the popup while connected swaps the data before anything syncs', async () => {
    const s = setup();
    s.b.write('todo:items', ['A task']);
    await s.connectAs('a');
    s.drives.b.put({ 'deian:v1:todo:items': { v: JSON.stringify({ v: 1, d: ['B task'] }), t: 5 } });
    s.t.setNow(s.t.timers.now() + 2 * 3600_000); // token expired
    s.e.syncNow();
    expect(s.e.getStatus().state).toBe('reconnect');
    s.pick('b');
    s.e.reconnect();
    await until(() => s.e.getStatus().state === 'synced', 'synced as b');
    expect(s.b.read('todo:items')).toEqual(['B task']);
    expect(JSON.stringify(s.drives.b.entries())).not.toContain('A task');
    expect(s.drives.a.entries()['deian:v1:todo:items'].v).toContain('A task');
    expect(s.b.kv.getItem(K_PROFILE + 'u-a')).toContain('A task');
  });

  it('data made while signed out goes to the account that connects', async () => {
    const s = setup();
    await s.connectAs('a');
    await s.e.disconnect();
    s.b.write('picker:items', ['guest']);
    await s.connectAs('b');
    expect(s.drives.b.entries()['deian:v1:picker:items'].v).toContain('guest');
    expect(JSON.stringify(s.drives.a.entries())).not.toContain('guest');
  });
});
