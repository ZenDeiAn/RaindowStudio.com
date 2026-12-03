/**
 * Fetch the emoji this site uses from Microsoft Fluent Emoji (MIT) and turn them into tiny WebPs.
 *   npm run emoji            # only missing ones
 *   npm run emoji -- --force # rebuild all
 *
 * Animated ones come from microsoft/fluentui-emoji-animated (256px APNG, ~2 MB each) and become
 * an 80px animated WebP (~40–70 KB) + a still first frame (~3 KB). Emoji that have no animated
 * version use the static 3D art from microsoft/fluentui-emoji.
 * Needs ffmpeg on PATH (local only — the outputs are committed, Netlify never runs this).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../vite-plugins/content-core';

const SIZE = 80;
const OUT = path.join(ROOT, 'public/emoji');
const MANIFEST = path.join(ROOT, 'content/generated/emoji.json');
const force = process.argv.includes('--force');

/** slug → Fluent asset folder name. `anim: false` = static 3D (no animated version exists). */
export const EMOJI: Record<string, { name: string; anim: boolean; char: string }> = {
  'alien-monster': { name: 'Alien monster', anim: true, char: '👾' },
  'camera-with-flash': { name: 'Camera with flash', anim: true, char: '📸' },
  dragon: { name: 'Dragon', anim: true, char: '🐉' },
  robot: { name: 'Robot', anim: true, char: '🤖' },
  'waving-hand': { name: 'Waving hand', anim: true, char: '👋' },
  'writing-hand': { name: 'Writing hand', anim: true, char: '✍️' },
  ghost: { name: 'Ghost', anim: true, char: '👻' },
  'hot-beverage': { name: 'Hot beverage', anim: true, char: '☕' },
  'hundred-points': { name: 'Hundred points', anim: true, char: '💯' },
  'love-letter': { name: 'Love letter', anim: true, char: '💌' },
  'mechanical-arm': { name: 'Mechanical arm', anim: true, char: '🦾' },
  rocket: { name: 'Rocket', anim: true, char: '🚀' },
  rainbow: { name: 'Rainbow', anim: true, char: '🌈' },
  'musical-notes': { name: 'Musical notes', anim: true, char: '🎶' },
  compass: { name: 'Compass', anim: true, char: '🧭' },
  'flexed-biceps': { name: 'Flexed biceps', anim: true, char: '💪' },
  'roller-skate': { name: 'Roller skate', anim: true, char: '🛼' },
  'milky-way': { name: 'Milky way', anim: true, char: '🌌' },
  'glowing-star': { name: 'Glowing star', anim: true, char: '🌟' },
  'video-game': { name: 'Video game', anim: false, char: '🎮' },
  'clapper-board': { name: 'Clapper board', anim: false, char: '🎬' },
  'artist-palette': { name: 'Artist palette', anim: false, char: '🎨' },
  'light-bulb': { name: 'Light bulb', anim: false, char: '💡' },
  'hammer-and-wrench': { name: 'Hammer and wrench', anim: false, char: '🛠️' },
  'magnifying-glass': { name: 'Magnifying glass tilted left', anim: false, char: '🔍' },
  guitar: { name: 'Guitar', anim: false, char: '🎸' },
  videocassette: { name: 'Videocassette', anim: false, char: '📼' },
};

const API = 'https://api.github.com/repos/microsoft';
const headers = { 'User-Agent': 'deian-site-emoji-script', Accept: 'application/vnd.github+json' };

const fileUrl = (repo: string, p: string) =>
  `https://${repo.endsWith('animated') ? 'media.githubusercontent.com/media' : 'raw.githubusercontent.com'}/microsoft/${repo}/main/${p.split('/').map(encodeURIComponent).join('/')}`;

/** Path of the PNG inside the repo. Tries the usual naming first (no API call), then lists the folder. */
async function listPng(repo: string, dir: string): Promise<string | null> {
  const snake = dir.split('/')[1].toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const guess = `${dir}/${snake}_${repo.endsWith('animated') ? 'animated' : '3d'}.png`;
  if ((await fetch(fileUrl(repo, guess), { method: 'HEAD', headers: { 'User-Agent': headers['User-Agent'] } })).ok) return guess;
  // GitHub API: 60 requests/hour without a token — only used for unusual names / skin-tone folders
  for (const d of [dir, dir.replace(/\/([^/]+)$/, '/Default/$1')]) {
    const res = await fetch(`${API}/${repo}/contents/${d.split('/').map(encodeURIComponent).join('/')}`, { headers });
    if (!res.ok) continue;
    const items = (await res.json()) as { name: string; path: string }[];
    const png = items.find((i) => i.name.endsWith('.png'));
    if (png) return png.path;
  }
  return null;
}

async function download(url: string): Promise<Buffer> {
  const res = await fetch(url, { headers: { 'User-Agent': headers['User-Agent'] } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.subarray(0, 4).toString('latin1') !== '\x89PNG') throw new Error(`not a PNG (Git LFS pointer?): ${url}`);
  return buf;
}

function ffmpeg(args: string[]) {
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
}

async function main() {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  } catch {
    throw new Error('ffmpeg is required (install it and make sure it is on PATH).');
  }
  fs.mkdirSync(OUT, { recursive: true });
  const tmp = path.join(ROOT, '.tmp/emoji');
  fs.mkdirSync(tmp, { recursive: true });
  const manifest: Record<string, { anim: boolean; char: string }> = {};
  let bytes = 0;

  for (const [slug, e] of Object.entries(EMOJI)) {
    manifest[slug] = { anim: e.anim, char: e.char };
    const main = path.join(OUT, `${slug}.webp`);
    const still = path.join(OUT, `${slug}.still.webp`);
    if (!force && fs.existsSync(main) && (!e.anim || fs.existsSync(still))) {
      bytes += fs.statSync(main).size;
      continue;
    }
    const repo = e.anim ? 'fluentui-emoji-animated' : 'fluentui-emoji';
    const p = await listPng(repo, `assets/${e.name}/${e.anim ? 'animated' : '3D'}`);
    if (!p) throw new Error(`${slug}: "${e.name}" not found in ${repo}`);
    const src = path.join(tmp, `${slug}.png`);
    fs.writeFileSync(src, await download(fileUrl(repo, p)));

    if (e.anim) {
      // 12 fps is plenty at this size and roughly halves the file
      ffmpeg(['-i', src, '-vf', `fps=12,scale=${SIZE}:${SIZE}:flags=lanczos`, '-c:v', 'libwebp_anim', '-q:v', '55', '-compression_level', '6', '-loop', '0', main]);
      ffmpeg(['-i', src, '-frames:v', '1', '-vf', `scale=${SIZE}:${SIZE}:flags=lanczos`, '-c:v', 'libwebp', '-q:v', '80', still]);
    } else {
      await sharp(src).resize(SIZE, SIZE).webp({ quality: 80, effort: 6 }).toFile(main);
    }
    bytes += fs.statSync(main).size;
    console.log(`✓ ${e.char} ${slug.padEnd(20)} ${(fs.statSync(main).size / 1024).toFixed(1)} KB${e.anim ? ' (animated)' : ''}`);
  }

  // Microsoft's MIT notice must travel with the files
  fs.writeFileSync(
    path.join(OUT, 'LICENSE.txt'),
    `Emoji artwork: Microsoft Fluent Emoji (https://github.com/microsoft/fluentui-emoji)
and Fluent Emoji Animated (https://github.com/microsoft/fluentui-emoji-animated).
Resized and re-encoded as WebP for this site.

MIT License

Copyright (c) Microsoft Corporation.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`,
  );
  fs.mkdirSync(path.dirname(MANIFEST), { recursive: true });
  fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');
  console.log(`emoji: ${Object.keys(EMOJI).length} total, ${(bytes / 1024).toFixed(0)} KB of main files`);
}

main().catch((e) => {
  console.error('[emoji]', e instanceof Error ? e.message : e);
  process.exit(1);
});
