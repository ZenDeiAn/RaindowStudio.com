// Pure helpers for the decision wheel (no DOM, no React) — unit-tested in logic.test.ts.

export const MIN_ITEMS = 2;
export const MAX_ITEMS = 24;
export const MAX_ITEM_LENGTH = 60;

/** Source of uniformly random 32-bit unsigned integers (injectable for tests). */
export type RandomU32 = () => number;

export const cryptoU32: RandomU32 = () => {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0];
};

/** Unbiased random integer in [0, n) via rejection sampling. */
export function pickIndex(n: number, rand: RandomU32 = cryptoU32): number {
  if (!Number.isInteger(n) || n < 1) throw new RangeError('n must be a positive integer');
  if (n === 1) return 0;
  const limit = Math.floor(0x100000000 / n) * n;
  for (;;) {
    const x = rand() >>> 0;
    if (x < limit) return x % n;
  }
}

/** Random float in [0, 1) from the crypto source. */
export const randomUnit = (rand: RandomU32 = cryptoU32) => (rand() >>> 0) / 0x100000000;

const mod = (a: number, m: number) => ((a % m) + m) % m;

/**
 * Wheel geometry: segment i spans [i·seg, (i+1)·seg) degrees clockwise from 12 o'clock; the pointer sits at the top.
 * Returns the wheel rotation (0 ≤ r < 360, clockwise) that puts the point at `offset` (0..1) inside segment `index`
 * under the pointer. offset 0.5 = segment centre.
 */
export function angleForIndex(index: number, count: number, offset = 0.5): number {
  const seg = 360 / count;
  return mod(360 - (index + offset) * seg, 360);
}

/** Which segment is under the pointer for a given (clockwise) wheel rotation. */
export function indexAtRotation(rotation: number, count: number): number {
  const seg = 360 / count;
  return Math.min(count - 1, Math.floor(mod(360 - mod(rotation, 360), 360) / seg));
}

/** Next absolute rotation, always moving forward by at least `turns` full turns, landing on `index`. */
export function nextRotation(current: number, index: number, count: number, turns = 5, offset = 0.5): number {
  const target = angleForIndex(index, count, offset);
  const delta = mod(target - mod(current, 360), 360);
  return current + turns * 360 + delta;
}

/** One item per line; trimmed, blanks dropped, long items clipped. (Not capped — the UI warns above MAX_ITEMS.) */
export function parseItems(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((s) => s.trim().slice(0, MAX_ITEM_LENGTH))
    .filter(Boolean);
}

/** Value for the ?items= query parameter: encodeURIComponent of each item, joined by "|". */
export function serializeItems(items: string[]): string {
  return items.map((s) => encodeURIComponent(s.replace(/\|/g, '/'))).join('|');
}

/** Inverse of serializeItems, for a value already decoded by URLSearchParams.get(). */
export function parseSharedItems(value: string | null): string[] | null {
  if (!value) return null;
  const items = value
    .split('|')
    .map((s) => s.trim().slice(0, MAX_ITEM_LENGTH))
    .filter(Boolean)
    .slice(0, MAX_ITEMS);
  return items.length >= MIN_ITEMS ? items : null;
}

/** Draw `n` distinct entries (without replacement) in draw order — partial Fisher–Yates. */
export function drawLots<T>(items: readonly T[], n: number, rand: RandomU32 = cryptoU32): T[] {
  const pool = items.slice();
  const k = Math.max(0, Math.min(Math.floor(n), pool.length));
  for (let i = 0; i < k; i++) {
    const j = i + pickIndex(pool.length - i, rand);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, k);
}

/** n dice values 1..6. */
export function rollDice(n: number, rand: RandomU32 = cryptoU32): number[] {
  return Array.from({ length: n }, () => pickIndex(6, rand) + 1);
}
