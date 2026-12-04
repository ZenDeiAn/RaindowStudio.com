import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyExternal, exportAll, importAll, listKeys, onKeyChange, readKey, writeKey } from './storage';

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
  };
}

describe('storage change notifications (for Drive sync)', () => {
  beforeEach(() => {
    (globalThis as { localStorage?: Storage }).localStorage = memoryStorage();
  });
  afterEach(() => {
    delete (globalThis as { localStorage?: Storage }).localStorage;
  });

  it('writeKey notifies, applyExternal does not', () => {
    const seen: string[] = [];
    const off = onKeyChange((k) => seen.push(k));
    writeKey('deian:v1:todo:items', '{"v":1,"d":[]}');
    applyExternal('deian:v1:notes:notes', '{"v":1,"d":["x"]}');
    off();
    writeKey('deian:v1:todo:filter', '{"v":1,"d":"all"}');
    expect(seen).toEqual(['deian:v1:todo:items']);
    expect(readKey('deian:v1:notes:notes')).toBe('{"v":1,"d":["x"]}');
  });

  it('lists only tool keys', () => {
    localStorage.setItem('theme', 'dark');
    localStorage.setItem('deian:sync:meta', '{}');
    writeKey('deian:v1:a:b', '1');
    expect(listKeys()).toEqual(['deian:v1:a:b']);
  });

  it('import notifies sync so imported data gets uploaded', () => {
    writeKey('deian:v1:a:b', '{"v":1,"d":1}');
    const backup = exportAll();
    localStorage.clear();
    const seen: string[] = [];
    const off = onKeyChange((k) => seen.push(k));
    expect(importAll(backup)).toBe(1);
    off();
    expect(seen).toEqual(['deian:v1:a:b']);
  });
});
