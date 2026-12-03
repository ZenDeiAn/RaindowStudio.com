// Browser-only helpers for the EXIF tool: lazy exifr loading, parsing, and metadata stripping by re-encoding.
import type { Tags } from './format';

type Exifr = typeof import('exifr').default;
let exifrPromise: Promise<Exifr> | null = null;

/** exifr is only downloaded once the user actually picks a file. */
export function loadExifr(): Promise<Exifr> {
  exifrPromise ??= import('exifr').then((m) => m.default);
  return exifrPromise;
}

const asTags = (v: unknown): Tags | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Tags) : null);

/** Every tag exifr can read (EXIF, GPS, XMP, IPTC, ICC, PNG header), merged into one object. */
export async function readAllTags(file: Blob): Promise<Tags | null> {
  const exifr = await loadExifr();
  const out: unknown = await exifr.parse(file, {
    tiff: true,
    ifd1: false,
    exif: true,
    gps: true,
    interop: false,
    xmp: true,
    iptc: true,
    icc: true,
    jfif: false,
    ihdr: true,
    makerNote: false,
    userComment: true,
    mergeOutput: true,
  });
  return asTags(out);
}

/** Identifying metadata left in a file (EXIF/GPS/XMP/IPTC). ICC colour profiles and PNG headers are not personal, so ignored. */
export async function countPersonalTags(file: Blob): Promise<number> {
  const exifr = await loadExifr();
  try {
    const out = asTags(await exifr.parse(file, { tiff: true, exif: true, gps: true, xmp: true, iptc: true, icc: false, jfif: false, ihdr: false, mergeOutput: true }));
    return out ? Object.keys(out).length : 0;
  } catch {
    return 0; // nothing parseable
  }
}

interface Decoded {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
}

async function decode(file: Blob): Promise<Decoded> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
    } catch {
      /* fall back to <img> (older Safari, some formats) */
    }
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
  return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
}

/** iOS Safari refuses canvases above ~16.7 MP; stay under it everywhere. */
const MAX_PIXELS = 16_777_216;

export interface CleanResult {
  blob: Blob;
  type: 'image/jpeg' | 'image/png';
  width: number;
  height: number;
  downscaled: boolean;
}

/** Draw the pixels onto a fresh canvas and re-encode: the new file carries no metadata at all. */
export async function stripMetadata(file: File): Promise<CleanResult> {
  const type: CleanResult['type'] = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  const img = await decode(file);
  try {
    const scale = Math.min(1, Math.sqrt(MAX_PIXELS / (img.width * img.height)));
    const width = Math.max(1, Math.floor(img.width * scale));
    const height = Math.max(1, Math.floor(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no 2d context');
    if (type === 'image/jpeg') {
      ctx.fillStyle = '#ffffff'; // JPEG has no alpha: flatten transparent areas onto white
      ctx.fillRect(0, 0, width, height);
    }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img.source, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.92));
    if (!blob) throw new Error('encode failed');
    // release the big canvas buffer early (helps mobile memory)
    canvas.width = 0;
    canvas.height = 0;
    return { blob, type, width, height, downscaled: scale < 1 };
  } finally {
    img.close();
  }
}
