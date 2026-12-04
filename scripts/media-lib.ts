// Pure helpers for the media pipeline (unit-tested in media-lib.test.ts).

export const IMAGE_EXT = /\.(jpe?g|png|webp|tiff?|avif)$/i;

export function globToRegExp(glob: string): RegExp {
  const esc = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
  return new RegExp(`^${esc}$`, 'i');
}

export function matchesFilters(name: string, include?: string[], exclude?: string[]): boolean {
  if (!IMAGE_EXT.test(name)) return false;
  if (include?.length && !include.some((g) => globToRegExp(g).test(name))) return false;
  if (exclude?.length && exclude.some((g) => globToRegExp(g).test(name))) return false;
  return true;
}

/** "Cafe (3).jpg" → "cafe-3"; keeps Hangul / CJK characters. */
export function slugKey(fileName: string): string {
  return fileName
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[^a-z0-9ㄱ-ㆎ가-힣㐀-鿿]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Extract a timestamp from common file-name patterns, interpreted as Korea time (+09:00):
 *  Image_20261203185027_39_12.jpg · IMG_20250101_120000.jpg · 2025-01-01 12.00.00.jpg · PXL_20250101_120000000.jpg
 */
export function dateFromFileName(fileName: string): string | null {
  const full = fileName.match(/(20\d{2})(\d{2})(\d{2})[_\-T ]?(\d{2})(\d{2})(\d{2})/);
  if (full) {
    const [, y, mo, d, h, mi, s] = full;
    if (valid(+mo, +d, +h, +mi, +s)) return `${y}-${mo}-${d}T${h}:${mi}:${s}+09:00`;
  }
  const dashed = fileName.match(/(20\d{2})[-_.](\d{2})[-_.](\d{2})(?:[ _T-](\d{2})[.:\-](\d{2})[.:\-](\d{2}))?/);
  if (dashed) {
    const [, y, mo, d, h = '12', mi = '00', s = '00'] = dashed;
    if (valid(+mo, +d, +h, +mi, +s)) return `${y}-${mo}-${d}T${h}:${mi}:${s}+09:00`;
  }
  return null;
}

function valid(mo: number, d: number, h: number, mi: number, s: number) {
  return mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && h <= 23 && mi <= 59 && s <= 59;
}

/** EXIF date (no timezone) → ISO string in +09:00 unless an offset is known. */
export function exifDateToIso(value: unknown, offset = '+09:00'): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    // exifr returns a Date built in the *local* timezone of this machine; rebuild the wall-clock time.
    const p = (n: number) => String(n).padStart(2, '0');
    return `${value.getFullYear()}-${p(value.getMonth() + 1)}-${p(value.getDate())}T${p(value.getHours())}:${p(value.getMinutes())}:${p(value.getSeconds())}${offset}`;
  }
  return null;
}

export function photoId(takenAtIso: string, hash: string): string {
  const day = takenAtIso.slice(0, 10).replace(/-/g, '');
  return `${day}-${hash.slice(0, 6)}`;
}

/** Widths to output for an image: configured widths that fit, plus the original width as the largest variant. */
export function variantWidths(sourceWidth: number, configured: number[]): number[] {
  const max = Math.max(...configured);
  const fit = configured.filter((w) => w < sourceWidth);
  if (sourceWidth <= max) fit.push(sourceWidth);
  else if (!fit.includes(max)) fit.push(max);
  return [...new Set(fit)].sort((a, b) => a - b);
}

export function formatShutter(exposure?: number): string | undefined {
  if (!exposure || exposure <= 0) return undefined;
  if (exposure >= 1) return `${Math.round(exposure * 10) / 10}s`;
  return `1/${Math.round(1 / exposure)}`;
}

export function toHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

/**
 * Photo fields the owner edits by hand (in gallery.json directly, or with the Gallery page's dev-only
 * editors). The media script never overwrites them: unchanged photos are skipped entirely, and on
 * `--force` re-processing these are copied over from the existing manifest entry.
 */
export const HAND_EDITABLE_KEYS = ['caption', 'alt', 'featured', 'hidden', 'addedAt', 'takenAt', 'takenTo', 'place', 'tags'] as const;

type HandEditable = Partial<Record<(typeof HAND_EDITABLE_KEYS)[number], unknown>>;

/** Copy the hand-editable fields of `prev` onto the freshly generated `next` (mutates and returns `next`). */
export function keepHandEdits<T extends HandEditable>(prev: HandEditable, next: T): T {
  for (const k of HAND_EDITABLE_KEYS) {
    if (prev[k] !== undefined) (next as HandEditable)[k] = prev[k];
  }
  return next;
}
