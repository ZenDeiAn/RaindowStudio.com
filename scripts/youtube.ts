// Fetch the latest Storyforge videos at build time (runs before `vite build`).
// Never fails the build: on any error the previous content/generated/youtube.json is kept.
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { site } from '../content/site.ts';
import type { YoutubeFeed, YoutubeVideo } from '../src/lib/types.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'content/generated/youtube.json');

const decode = (s: string) =>
  s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

export function parseFeed(xml: string, limit = 6): YoutubeVideo[] {
  const entries = xml.split('<entry>').slice(1);
  return entries.slice(0, limit).map((e) => {
    const id = e.match(/<yt:videoId>([^<]+)/)?.[1] ?? '';
    return {
      id,
      title: decode(e.match(/<title>([^<]*)<\/title>/)?.[1] ?? ''),
      published: e.match(/<published>([^<]+)/)?.[1] ?? '',
      thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    };
  }).filter((v) => v.id);
}

async function main() {
  const prev: YoutubeFeed = existsSync(OUT) ? JSON.parse(await readFile(OUT, 'utf8')) : { fetchedAt: null, videos: [] };
  try {
    const ctrl = AbortSignal.timeout(10_000);
    const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${site.youtube.channelId}`, { signal: ctrl });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const videos = parseFeed(await res.text());
    if (!videos.length) throw new Error('feed had no entries');
    const next: YoutubeFeed = { fetchedAt: new Date().toISOString(), videos };
    await mkdir(path.dirname(OUT), { recursive: true });
    await writeFile(OUT, JSON.stringify(next, null, 2) + '\n');
    console.log(`✓ youtube: ${videos.length} videos (latest: ${videos[0].title})`);
  } catch (err) {
    console.warn(`! youtube: fetch failed (${(err as Error).message}) — keeping ${prev.videos.length} cached video(s)`);
    if (!existsSync(OUT)) {
      await mkdir(path.dirname(OUT), { recursive: true });
      await writeFile(OUT, JSON.stringify(prev, null, 2) + '\n');
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) void main();
