// Pure colour maths for the Photo Palette tool (no DOM) — unit tested in kmeans.test.ts.
// k-means in RGB with k-means++ seeding from a seeded RNG, so the same photo always gives the same palette.

export interface Swatch {
  r: number;
  g: number;
  b: number;
  /** number of pixels in this cluster */
  count: number;
  /** count / all opaque pixels, 0…1 */
  share: number;
}

export interface KMeansOptions {
  seed?: number;
  maxIter?: number;
  /** pixels with alpha below this are ignored (default 8 ≈ fully transparent) */
  minAlpha?: number;
}

/** Small, fast, seedable PRNG (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Extract up to k dominant colours from RGBA pixel data (e.g. ImageData.data).
 * Returns fewer than k swatches when the image has fewer distinct colours. Sorted by share, largest first.
 */
export function extractPalette(data: ArrayLike<number>, k: number, opts: KMeansOptions = {}): Swatch[] {
  const { seed = 0x9e3779b9, maxIter = 30, minAlpha = 8 } = opts;

  // gather opaque pixels, deduplicated into a weighted list (photos downscaled to 160 px still repeat a lot)
  const index = new Map<number, number>();
  const cols: number[] = [];
  const weights: number[] = [];
  for (let i = 0; i + 3 < data.length; i += 4) {
    if (data[i + 3] < minAlpha) continue;
    const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    const at = index.get(key);
    if (at === undefined) {
      index.set(key, weights.length);
      cols.push(data[i], data[i + 1], data[i + 2]);
      weights.push(1);
    } else weights[at]++;
  }
  const n = weights.length;
  if (n === 0 || k < 1) return [];
  const total = weights.reduce((s, w) => s + w, 0);
  const px = Float64Array.from(cols);
  const w = Float64Array.from(weights);

  // ── k-means++ seeding (weighted by pixel count)
  const rng = mulberry32(seed);
  const centers: number[] = [];
  const dist = new Float64Array(n).fill(Infinity);
  const pick = (target: number, weightOf: (i: number) => number) => {
    let acc = 0;
    for (let i = 0; i < n; i++) {
      acc += weightOf(i);
      if (acc >= target) return i;
    }
    return n - 1;
  };
  let first = pick(rng() * total, (i) => w[i]);
  for (let c = 0; c < k; c++) {
    if (c > 0) {
      let sum = 0;
      for (let i = 0; i < n; i++) sum += w[i] * dist[i];
      if (sum <= 0) break; // fewer distinct colours than k
      first = pick(rng() * sum, (i) => w[i] * dist[i]);
    }
    const cr = px[first * 3], cg = px[first * 3 + 1], cb = px[first * 3 + 2];
    centers.push(cr, cg, cb);
    for (let i = 0; i < n; i++) {
      const dr = px[i * 3] - cr, dg = px[i * 3 + 1] - cg, db = px[i * 3 + 2] - cb;
      const d = dr * dr + dg * dg + db * db;
      if (d < dist[i]) dist[i] = d;
    }
  }
  const kk = centers.length / 3;

  // ── Lloyd iterations
  const assign = new Int32Array(n).fill(-1);
  const sums = new Float64Array(kk * 4);
  for (let iter = 0; iter < maxIter; iter++) {
    let changed = 0;
    for (let i = 0; i < n; i++) {
      const r = px[i * 3], g = px[i * 3 + 1], b = px[i * 3 + 2];
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < kk; c++) {
        const dr = r - centers[c * 3], dg = g - centers[c * 3 + 1], db = b - centers[c * 3 + 2];
        const d = dr * dr + dg * dg + db * db;
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      if (assign[i] !== best) {
        assign[i] = best;
        changed++;
      }
    }
    sums.fill(0);
    for (let i = 0; i < n; i++) {
      const c = assign[i];
      sums[c * 4] += px[i * 3] * w[i];
      sums[c * 4 + 1] += px[i * 3 + 1] * w[i];
      sums[c * 4 + 2] += px[i * 3 + 2] * w[i];
      sums[c * 4 + 3] += w[i];
    }
    for (let c = 0; c < kk; c++) {
      const cw = sums[c * 4 + 3];
      if (cw > 0) {
        centers[c * 3] = sums[c * 4] / cw;
        centers[c * 3 + 1] = sums[c * 4 + 1] / cw;
        centers[c * 3 + 2] = sums[c * 4 + 2] / cw;
      }
    }
    if (changed === 0) break;
  }

  const out: Swatch[] = [];
  for (let c = 0; c < kk; c++) {
    const count = sums[c * 4 + 3];
    if (count <= 0) continue; // empty cluster
    out.push({
      r: clamp255(centers[c * 3]),
      g: clamp255(centers[c * 3 + 1]),
      b: clamp255(centers[c * 3 + 2]),
      count,
      share: count / total,
    });
  }
  return out.sort((a, b) => b.count - a.count);
}

const clamp255 = (v: number) => Math.min(255, Math.max(0, Math.round(v)));

// ───────────── colour formatting

export function rgbToHex({ r, g, b }: { r: number; g: number; b: number }): string {
  return `#${[r, g, b].map((v) => clamp255(v).toString(16).padStart(2, '0')).join('')}`;
}

/** HSL with h in degrees (0–359), s and l in percent — all rounded. */
export function rgbToHsl({ r, g, b }: { r: number; g: number; b: number }): { h: number; s: number; l: number } {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h: Math.round(h) % 360, s: Math.round(s * 100), l: Math.round(l * 100) };
}

export const formatRgb = (c: { r: number; g: number; b: number }) => `rgb(${c.r}, ${c.g}, ${c.b})`;
export function formatHsl(c: { r: number; g: number; b: number }) {
  const { h, s, l } = rgbToHsl(c);
  return `hsl(${h}, ${s}%, ${l}%)`;
}

/** WCAG relative luminance, 0 (black) … 1 (white). */
export function luminance({ r, g, b }: { r: number; g: number; b: number }): number {
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Black or white — whichever reads better on this colour. */
export const textOn = (c: { r: number; g: number; b: number }) => (luminance(c) > 0.4 ? '#000000' : '#ffffff');

export type SortMode = 'share' | 'lightness';
export function sortSwatches(list: Swatch[], mode: SortMode): Swatch[] {
  const copy = [...list];
  return mode === 'share' ? copy.sort((a, b) => b.count - a.count) : copy.sort((a, b) => luminance(b) - luminance(a));
}

export function toCssVariables(list: Swatch[]): string {
  return `:root {\n${list.map((c, i) => `  --color-${i + 1}: ${rgbToHex(c)};`).join('\n')}\n}\n`;
}

/** Fit (w, h) inside a max side, never upscaling. */
export function fitWithin(w: number, h: number, max: number): { w: number; h: number } {
  if (w <= 0 || h <= 0) return { w: 0, h: 0 };
  const s = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}
