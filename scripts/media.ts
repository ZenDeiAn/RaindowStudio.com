// npm run photos [-- --force] [-- --only gallery]
// Optimizes original photos into responsive WebP + manifests. See media.config.ts.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import exifr from 'exifr';
import sharp from 'sharp';
import config, { type CollectionConfig } from '../media.config.ts';
import type { MediaManifest, Photo, PhotoExif } from '../src/lib/types.ts';
import {
  dateFromFileName,
  exifDateToIso,
  formatShutter,
  keepHandEdits,
  matchesFilters,
  photoId,
  slugKey,
  toHex,
  variantWidths,
} from './media-lib.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const FORCE = args.includes('--force');
const ONLY = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;

sharp.cache(false);

interface SourceFile {
  abs: string;
  name: string;
  album: string;
}

async function listSources(c: CollectionConfig, dir: string): Promise<SourceFile[]> {
  const out: SourceFile[] = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    if (e.isFile() && matchesFilters(e.name, c.include, c.exclude)) {
      out.push({ abs: path.join(dir, e.name), name: e.name, album: 'daily' });
    } else if (e.isDirectory() && c.albums && !e.name.startsWith('.') && !e.name.startsWith('_')) {
      for (const f of await readdir(path.join(dir, e.name), { withFileTypes: true })) {
        if (f.isFile() && matchesFilters(f.name, c.include, c.exclude)) {
          out.push({ abs: path.join(dir, e.name, f.name), name: f.name, album: slugKey(e.name) || e.name });
        }
      }
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

async function readExif(buf: Buffer): Promise<{ takenAt: string | null; exif?: PhotoExif }> {
  try {
    const t = await exifr.parse(buf, {
      gps: false,
      pick: ['DateTimeOriginal', 'OffsetTimeOriginal', 'Make', 'Model', 'LensModel', 'FNumber', 'ExposureTime', 'ISO', 'FocalLength'],
    });
    if (!t) return { takenAt: null };
    const camera = [t.Make, t.Model].filter(Boolean).join(' ').replace(/^(\w+) \1/i, '$1').trim() || undefined;
    const exif: PhotoExif = {
      camera,
      lens: t.LensModel || undefined,
      f: t.FNumber || undefined,
      shutter: formatShutter(t.ExposureTime),
      iso: t.ISO || undefined,
      focal: t.FocalLength ? Math.round(t.FocalLength) : undefined,
    };
    const hasExif = Object.values(exif).some((v) => v !== undefined);
    return { takenAt: exifDateToIso(t.DateTimeOriginal, t.OffsetTimeOriginal || '+09:00'), exif: hasExif ? exif : undefined };
  } catch {
    return { takenAt: null };
  }
}

async function processFile(c: CollectionConfig, file: SourceFile, buf: Buffer, hash: string, outDir: string, keepId?: string): Promise<Photo> {
  const { takenAt: exifDate, exif } = await readExif(buf);
  const mtime = (await stat(file.abs)).mtime;
  const takenAt = exifDate ?? dateFromFileName(file.name) ?? mtime.toISOString();
  // --force keeps the existing id: the custom order and shared /gallery/<id> links refer to it
  const id = keepId ?? photoId(takenAt, hash);

  const base = sharp(buf, { failOn: 'none' }).rotate(); // apply EXIF orientation; output carries no metadata
  const meta = await sharp(buf, { failOn: 'none' }).metadata();
  const swap = (meta.orientation ?? 1) >= 5; // 90° rotations swap the axes
  const width = (swap ? meta.height : meta.width) ?? 0;
  const height = (swap ? meta.width : meta.height) ?? 0;
  const kernel = c.pixelArt ? 'nearest' : 'lanczos3';

  const widths = c.pixelArt ? [width] : variantWidths(width, c.widths ?? config.widths);
  const srcset = [];
  for (const w of widths) {
    const fileName = `${id}-${w}.webp`;
    await base
      .clone()
      .resize({ width: w, kernel })
      .webp(c.pixelArt ? { quality: 90, effort: 6 } : { quality: config.quality, effort: 6, smartSubsample: true })
      .toFile(path.join(outDir, fileName));
    srcset.push({ w, src: `/media/${c.name}/${fileName}` });
  }

  const lqipBuf = await base.clone().resize({ width: 16, kernel }).webp({ quality: 40 }).toBuffer();
  const stats = await base.clone().stats();
  const color = toHex(stats.dominant.r, stats.dominant.g, stats.dominant.b);

  let og: string | undefined;
  if (c.og) {
    const ogName = `${id}-og.jpg`;
    await base
      .clone()
      .resize({ width: 1200, height: 630, fit: c.pixelArt ? 'contain' : 'cover', position: 'attention', background: '#07060c', kernel })
      .flatten({ background: '#07060c' })
      .jpeg({ quality: 82, mozjpeg: true })
      .toFile(path.join(outDir, ogName));
    og = `/media/${c.name}/${ogName}`;
  }

  return {
    id,
    hash,
    key: slugKey(file.name),
    source: file.name,
    album: file.album,
    width,
    height,
    takenAt,
    addedAt: new Date().toISOString(),
    srcset,
    lqip: `data:image/webp;base64,${lqipBuf.toString('base64')}`,
    color,
    ...(og ? { og } : {}),
    ...(exif ? { exif } : {}),
  };
}

async function runCollection(c: CollectionConfig) {
  const srcDir = path.resolve(ROOT, c.source);
  const manifestPath = path.join(ROOT, 'content/media', `${c.name}.json`);
  const outDir = path.join(ROOT, 'public/media', c.name);
  const existing: MediaManifest = existsSync(manifestPath)
    ? JSON.parse(await readFile(manifestPath, 'utf8'))
    : { collection: c.name, updatedAt: '', photos: [] };

  if (!existsSync(srcDir)) {
    console.warn(`  ! ${c.name}: source folder not found (${srcDir}) — kept ${existing.photos.length} existing photo(s)`);
    return;
  }

  await mkdir(outDir, { recursive: true });
  await mkdir(path.dirname(manifestPath), { recursive: true });

  const byHash = new Map(existing.photos.map((p) => [p.hash, p]));
  const sources = await listSources(c, srcDir);
  let added = 0;
  let skipped = 0;
  const seen = new Set<string>();

  for (const file of sources) {
    const buf = await readFile(file.abs);
    const hash = createHash('sha1').update(buf).digest('hex').slice(0, 12);
    if (seen.has(hash)) continue; // identical file twice in the source folder
    seen.add(hash);
    const prev = byHash.get(hash);
    if (prev && !FORCE) {
      if (prev.album !== file.album) prev.album = file.album;
      skipped++;
      continue;
    }
    const photo = await processFile(c, file, buf, hash, outDir, prev?.id);
    // --force: keep hand-edited fields (caption, alt, place, tags, a hand-set takenAt …) and the original "added" date
    if (prev) keepHandEdits(prev, photo);
    byHash.set(hash, photo);
    added++;
    process.stdout.write(`  + ${c.name}/${photo.id}  (${file.name})\n`);
  }

  const photos = [...byHash.values()].sort(
    (a, b) => b.takenAt.localeCompare(a.takenAt) || b.source.localeCompare(a.source, undefined, { numeric: true }),
  );

  // Prune generated files that no manifest entry references any more.
  const referenced = new Set(photos.flatMap((p) => [...p.srcset.map((s) => path.basename(s.src)), p.og ? path.basename(p.og) : '']));
  let pruned = 0;
  for (const f of await readdir(outDir, { withFileTypes: true })) {
    if (f.isFile() && !referenced.has(f.name)) {
      await rm(path.join(outDir, f.name));
      pruned++;
    }
  }

  const manifest: MediaManifest = { collection: c.name, updatedAt: added || pruned ? new Date().toISOString() : existing.updatedAt || new Date().toISOString(), photos };
  if (existing.order) manifest.order = existing.order; // hand-set display order (edited from the Gallery page in dev)
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  console.log(`✓ ${c.name}: ${added} added · ${skipped} unchanged · ${pruned} file(s) pruned · ${photos.length} total`);
}

/** Default social preview image: avatar + name, Instagram-clean style. */
async function buildDefaultOg() {
  const avatarManifest = path.join(ROOT, 'content/media/avatar.json');
  if (!existsSync(avatarManifest)) return;
  const m: MediaManifest = JSON.parse(await readFile(avatarManifest, 'utf8'));
  const first = m.photos.filter((p) => !p.hidden).sort((a, b) => a.source.localeCompare(b.source))[0];
  if (!first) return;
  const biggest = first.srcset[first.srcset.length - 1];
  const avatar = await sharp(path.join(ROOT, 'public', biggest.src))
    .resize(470, 470, { fit: 'cover' })
    .composite([{ input: Buffer.from('<svg width="470" height="470"><rect width="470" height="470" rx="40" ry="40"/></svg>'), blend: 'dest-in' }])
    .png()
    .toBuffer();
  // Instagram-clean: white card, story-ring gradient around the portrait, no glow
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
    <defs>
      <linearGradient id="ig" x1="0" y1="1" x2="1" y2="0">
        <stop offset="0" stop-color="#feda75"/><stop offset=".25" stop-color="#fa7e1e"/><stop offset=".5" stop-color="#d62976"/>
        <stop offset=".75" stop-color="#962fbf"/><stop offset="1" stop-color="#4f5bd5"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="630" fill="#ffffff"/>
    <rect x="68" y="68" width="494" height="494" rx="52" fill="url(#ig)"/>
    <rect x="74" y="74" width="482" height="482" rx="47" fill="#ffffff"/>
    <text x="630" y="250" font-family="'Segoe UI', Arial, sans-serif" font-weight="600" font-size="30" fill="#737373">@d3ian2en</text>
    <text x="624" y="362" font-family="'Segoe UI', Arial, sans-serif" font-weight="800" font-size="120" fill="#000000" letter-spacing="-4">DeiAn</text>
    <text x="630" y="432" font-family="'Malgun Gothic', 'Microsoft YaHei', sans-serif" font-size="40" fill="#737373">대안 · 大安</text>
    <rect x="630" y="474" width="300" height="6" rx="3" fill="url(#ig)"/>
    <text x="630" y="534" font-family="'Segoe UI', Arial, sans-serif" font-weight="600" font-size="28" fill="#0095f6">raindowstudio.com</text>
  </svg>`;
  await sharp(Buffer.from(svg))
    .composite([{ input: avatar, left: 80, top: 80 }])
    .jpeg({ quality: 86, mozjpeg: true })
    .toFile(path.join(ROOT, 'public/media/og-default.jpg'));
  console.log('✓ og-default.jpg');
}

async function main() {
  console.log(`Media pipeline${FORCE ? ' (--force)' : ''}`);
  for (const c of config.collections) {
    if (ONLY && c.name !== ONLY) continue;
    await runCollection(c);
  }
  await buildDefaultOg();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
