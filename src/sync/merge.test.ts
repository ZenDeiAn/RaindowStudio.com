import { describe, expect, it } from 'vitest';
import { buildFile, hash, isSyncedKey, localSnapshot, merge, parseFile, stampAll, stampOne, type LocalEntry, type Meta } from './merge';

const K = (s: string) => `deian:v1:${s}`;
const env = (d: unknown) => JSON.stringify({ v: 1, d });

describe('hash', () => {
  it('is stable and sensitive to changes', () => {
    expect(hash('abc')).toBe(hash('abc'));
    expect(hash('abc')).not.toBe(hash('abd'));
    expect(hash('')).not.toBe(hash(' '));
  });
});

describe('isSyncedKey', () => {
  it('only syncs tool keys, minus per-browser markers', () => {
    expect(isSyncedKey(K('notes:notes'))).toBe(true);
    expect(isSyncedKey('deian:sync:meta')).toBe(false);
    expect(isSyncedKey('theme')).toBe(false);
    expect(isSyncedKey(K('focus-timer:lastDone'))).toBe(false);
  });
});

describe('stamping', () => {
  it('gives first-seen keys t=0 and changed keys t=now', () => {
    const meta: Meta = {};
    expect(stampOne(meta, K('a'), env(1), 100)).toBe(true);
    expect(meta[K('a')].t).toBe(0);
    expect(stampOne(meta, K('a'), env(1), 200)).toBe(false);
    expect(stampOne(meta, K('a'), env(2), 300)).toBe(true);
    expect(meta[K('a')]).toEqual({ t: 300, h: hash(env(2)) });
  });

  it('stampAll keeps unchanged stamps, drops vanished keys, ignores foreign keys', () => {
    const meta: Meta = { [K('a')]: { t: 50, h: hash(env(1)), s: 1 }, [K('gone')]: { t: 1, h: 'x' } };
    const out = stampAll({ [K('a')]: env(1), [K('b')]: env(2), other: 'x' }, meta, 999);
    expect(out[K('a')]).toEqual({ t: 50, h: hash(env(1)), s: 1 });
    expect(out[K('b')].t).toBe(0);
    expect(out[K('gone')]).toBeUndefined();
    expect(out.other).toBeUndefined();
    expect(meta[K('gone')]).toBeDefined(); // input untouched
  });

  it('localSnapshot marks unsynced values dirty', () => {
    const values = { [K('a')]: env(1), [K('b')]: env(2) };
    const meta: Meta = { [K('a')]: { t: 5, h: hash(env(1)), s: 1 }, [K('b')]: { t: 7, h: hash(env(2)) } };
    const snap = localSnapshot(values, meta);
    expect(snap[K('a')]).toEqual({ v: env(1), t: 5, dirty: false });
    expect(snap[K('b')]).toEqual({ v: env(2), t: 7, dirty: true });
  });
});

describe('merge (per-key last write wins)', () => {
  const L = (v: string, t: number, dirty = true): LocalEntry => ({ v, t, dirty });

  it('unions keys from both sides', () => {
    const r = merge({ [K('a')]: L('A', 10) }, { [K('b')]: { v: 'B', t: 20 } });
    expect(r.merged).toEqual({ [K('a')]: { v: 'A', t: 10 }, [K('b')]: { v: 'B', t: 20 } });
    expect(r.applyLocal).toEqual({ [K('b')]: 'B' });
    expect(r.push).toBe(true);
  });

  it('newer local wins and is pushed', () => {
    const r = merge({ [K('a')]: L('new', 30) }, { [K('a')]: { v: 'old', t: 20 } });
    expect(r.merged[K('a')]).toEqual({ v: 'new', t: 30 });
    expect(r.applyLocal).toEqual({});
    expect(r.push).toBe(true);
  });

  it('newer remote wins and is applied; the losing unsynced local value is kept aside', () => {
    const r = merge({ [K('a')]: L('mine', 10) }, { [K('a')]: { v: 'theirs', t: 20 } });
    expect(r.merged[K('a')].v).toBe('theirs');
    expect(r.applyLocal).toEqual({ [K('a')]: 'theirs' });
    expect(r.overwritten).toEqual({ [K('a')]: 'mine' });
    expect(r.push).toBe(false);
  });

  it('a clean local value that lost is not kept aside', () => {
    const r = merge({ [K('a')]: L('old', 10, false) }, { [K('a')]: { v: 'new', t: 20 } });
    expect(r.overwritten).toEqual({});
  });

  it('never-synced local data (t=0) yields to Drive on a tie', () => {
    const r = merge({ [K('a')]: L('device-b', 0) }, { [K('a')]: { v: 'device-a', t: 0 } });
    expect(r.merged[K('a')].v).toBe('device-a');
    expect(r.overwritten[K('a')]).toBe('device-b');
  });

  it('equal values need no work', () => {
    const r = merge({ [K('a')]: L('same', 5, false) }, { [K('a')]: { v: 'same', t: 9 } });
    expect(r).toEqual({ merged: { [K('a')]: { v: 'same', t: 9 } }, applyLocal: {}, overwritten: {}, push: false });
  });

  it('neither side wipes the other', () => {
    const local = { [K('x')]: L('lx', 100), [K('shared')]: L('ls', 50) };
    const remote = { [K('y')]: { v: 'ry', t: 1 }, [K('shared')]: { v: 'rs', t: 60 } };
    const r = merge(local, remote);
    expect(Object.keys(r.merged).sort()).toEqual([K('shared'), K('x'), K('y')]);
    expect(r.merged[K('shared')].v).toBe('rs');
  });
});

describe('Drive file', () => {
  it('round-trips', () => {
    const entries = { [K('b')]: { v: env([1]), t: 2 }, [K('a')]: { v: env('x'), t: 1 } };
    const text = buildFile(entries, Date.UTC(2026, 0, 1));
    const parsed = JSON.parse(text);
    expect(parsed.app).toBe('deian-tools');
    expect(parsed.updatedAt).toBe('2026-01-01T00:00:00.000Z');
    expect(Object.keys(parsed.entries)).toEqual([K('a'), K('b')]);
    expect(parseFile(text)).toEqual(entries);
  });

  it('drops anything that is not a well-formed tool key', () => {
    const text = JSON.stringify({
      app: 'deian-tools',
      format: 1,
      entries: { [K('ok')]: { v: 'x', t: 1 }, theme: { v: 'dark', t: 1 }, [K('bad')]: { v: 5, t: 1 }, [K('nan')]: { v: 'x', t: 'no' } },
    });
    expect(parseFile(text)).toEqual({ [K('ok')]: { v: 'x', t: 1 } });
  });

  it('rejects foreign or newer files instead of overwriting them', () => {
    expect(() => parseFile('{"app":"other","entries":{}}')).toThrow();
    expect(() => parseFile('{"app":"deian-tools","format":99,"entries":{}}')).toThrow();
    expect(parseFile('')).toEqual({});
  });
});
