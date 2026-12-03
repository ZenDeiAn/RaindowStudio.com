// Pure formatting helpers for the EXIF tool (no DOM) — unit tested in format.test.ts.

export type Tags = Record<string, unknown>;

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Exposure time in seconds → "1/250 s", "1/2.5 s", "0.8 s", "30 s". */
export function formatShutter(seconds: unknown): string | null {
  const s = num(seconds);
  if (s === null || s <= 0) return null;
  if (s >= 1) return `${trim(s, 1)} s`;
  const inv = 1 / s;
  // camera-style reciprocals: 1/250, 1/3, 1/2.5, 1/1.6
  const rounded = Math.round(inv);
  if (Math.abs(inv - rounded) / inv < 0.03 || inv >= 10) return `1/${rounded} s`;
  // between ½ s and 1 s cameras show decimals (0.8 s); faster ones as 1/2.5
  return s >= 0.5 ? `${trim(s, 1)} s` : `1/${trim(inv, 1)} s`;
}

/** f-number → "f/2.8", "f/11". */
export function formatAperture(f: unknown): string | null {
  const v = num(f);
  return v !== null && v > 0 ? `f/${trim(v, 1)}` : null;
}

/** Focal length (+ optional 35 mm equivalent) → "35 mm", "4.2 mm (26 mm eq.)". */
export function formatFocal(mm: unknown, mm35?: unknown, eq = 'eq.'): string | null {
  const v = num(mm);
  if (v === null || v <= 0) return null;
  const e = num(mm35);
  return e && Math.round(e) !== Math.round(v) ? `${trim(v, 1)} mm (${Math.round(e)} mm ${eq})` : `${trim(v, 1)} mm`;
}

/** Degrees/minutes/seconds (+ N/S/E/W ref) → signed decimal degrees. Also accepts an already-decimal number. */
export function gpsToDecimal(dms: unknown, ref?: unknown): number | null {
  let v: number | null = null;
  if (typeof dms === 'number') v = Number.isFinite(dms) ? dms : null;
  else if (Array.isArray(dms) && dms.length > 0 && dms.every((x) => typeof x === 'number' && Number.isFinite(x))) {
    const [d, m = 0, s = 0] = dms as number[];
    v = Math.abs(d) + m / 60 + s / 3600;
    if (d < 0) v = -v;
  }
  if (v === null) return null;
  const r = typeof ref === 'string' ? ref.trim().toUpperCase()[0] : undefined;
  if (r === 'S' || r === 'W') v = -Math.abs(v);
  return v;
}

export interface GpsPoint {
  lat: number;
  lon: number;
}

/** Location from exifr output: prefers its computed latitude/longitude, falls back to the raw GPS tags. */
export function extractGps(tags: Tags): GpsPoint | null {
  const lat = num(tags.latitude) ?? gpsToDecimal(tags.GPSLatitude, tags.GPSLatitudeRef);
  const lon = num(tags.longitude) ?? gpsToDecimal(tags.GPSLongitude, tags.GPSLongitudeRef);
  if (lat === null || lon === null) return null;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  if (lat === 0 && lon === 0) return null; // "no fix" placeholder written by some cameras
  return { lat, lon };
}

export function osmUrl({ lat, lon }: GpsPoint): string {
  const la = lat.toFixed(6);
  const lo = lon.toFixed(6);
  return `https://www.openstreetmap.org/?mlat=${la}&mlon=${lo}#map=16/${la}/${lo}`;
}

export function formatCoord({ lat, lon }: GpsPoint): string {
  return `${Math.abs(lat).toFixed(5)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(5)}° ${lon >= 0 ? 'E' : 'W'}`;
}

/** 1536 → "1.5 KB", 2_400_000 → "2.29 MB". */
export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB'];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v >= 100 ? Math.round(v) : trim(v, v >= 10 ? 1 : 2)} ${units[i]}`;
}

/** Camera "Make Model" without the duplicated brand ("Canon Canon EOS R5" → "Canon EOS R5"). */
export function formatCamera(make: unknown, model: unknown): string | null {
  const ma = str(make);
  const mo = str(model);
  if (!mo) return ma;
  if (!ma) return mo;
  return mo.toLowerCase().startsWith(ma.split(/\s+/)[0].toLowerCase()) ? mo : `${ma} ${mo}`;
}

export function formatLens(tags: Tags): string | null {
  const model = str(tags.LensModel) ?? str(tags.Lens) ?? str(tags.LensInfo);
  if (!model) return null;
  const make = str(tags.LensMake);
  return make && !model.toLowerCase().includes(make.toLowerCase()) ? `${make} ${model}` : model;
}

export function pickIso(tags: Tags): number | null {
  for (const k of ['ISO', 'ISOSpeedRatings', 'PhotographicSensitivity', 'RecommendedExposureIndex']) {
    const v = tags[k];
    const n = Array.isArray(v) ? num(v[0]) : num(v);
    if (n !== null && n > 0) return n;
  }
  return null;
}

export function pickDate(tags: Tags): Date | null {
  for (const k of ['DateTimeOriginal', 'CreateDate', 'DateTimeDigitized', 'ModifyDate', 'DateTime']) {
    const v = tags[k];
    if (v instanceof Date && !Number.isNaN(v.getTime())) return v;
  }
  return null;
}

/** Human-readable value for the "all tags" table. */
export function formatTagValue(v: unknown, max = 160): string {
  let s: string;
  if (v === null || v === undefined) s = '';
  else if (v instanceof Date) s = Number.isNaN(v.getTime()) ? 'Invalid date' : v.toLocaleString();
  else if (v instanceof Uint8Array || v instanceof ArrayBuffer) s = `<binary, ${v.byteLength} bytes>`;
  else if (Array.isArray(v)) s = v.map((x) => formatTagValue(x, max)).join(', ');
  else if (typeof v === 'number') s = Number.isInteger(v) ? String(v) : String(Math.round(v * 1e6) / 1e6);
  else if (typeof v === 'object') {
    try {
      s = JSON.stringify(v);
    } catch {
      s = String(v);
    }
  } else s = String(v);
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

export function cleanFileName(name: string, type: 'image/jpeg' | 'image/png'): string {
  const base = name.replace(/\.[^./\\]+$/, '') || 'photo';
  return `${base}-clean.${type === 'image/png' ? 'png' : 'jpg'}`;
}

function trim(v: number, digits: number): string {
  return String(Math.round(v * 10 ** digits) / 10 ** digits);
}
