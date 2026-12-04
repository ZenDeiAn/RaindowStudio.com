/** Last build step: fail the deploy if something users or app stores rely on went missing. */
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv } from 'vite';
import { ROOT } from '../vite-plugins/content-core';
import { buildCsp, driveSyncConfigured } from './csp';
import { site } from '../content/site';

const DIST = path.join(ROOT, 'dist');
const errors: string[] = [];
const must = (rel: string, why: string) => {
  if (!fs.existsSync(path.join(DIST, rel))) errors.push(`missing ${rel} (${why})`);
};

// Legal pages linked from Google Play listings — these URLs must never break.
for (const g of site.studio.games) {
  must(g.privacyUrl.replace(/^\//, ''), `privacy policy for ${g.id}`);
  if (g.supportUrl) must(g.supportUrl.replace(/^\//, ''), `support page for ${g.id}`);
}

for (const f of ['index.html', 'rss.xml', 'rss.ko.xml', 'rss.en.xml', 'rss.zh.xml', 'sitemap.xml', 'robots.txt', 'site.webmanifest', 'theme-init.js', 'media/og-default.jpg']) must(f, 'core file');
for (const r of ['blog', 'gallery', 'studio', 'about', 'widgets']) must(`${r}.html`, 'route head');

for (const dir of fs.readdirSync(path.join(ROOT, 'content/posts'), { withFileTypes: true })) {
  if (!dir.isDirectory()) continue;
  const postDir = path.join(ROOT, 'content/posts', dir.name);
  const isDraft = fs
    .readdirSync(postDir)
    .filter((f) => f.endsWith('.md'))
    .some((f) => /^draft:\s*true\s*$/m.test(fs.readFileSync(path.join(postDir, f), 'utf8')));
  if (!isDraft && !fs.existsSync(path.join(DIST, 'blog', `${dir.name}.html`))) errors.push(`missing blog/${dir.name}.html`);
}

// Nothing from the old AI-Studio/CDN setup may sneak back in.
const index = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
for (const bad of ['cdn.tailwindcss.com', 'aistudiocdn', 'importmap']) if (index.includes(bad)) errors.push(`index.html still references ${bad}`);
if (!/<meta http-equiv="Content-Security-Policy"/.test(index)) errors.push('index.html has no CSP meta');

// CSP must match scripts/csp.ts: Google sources only when the optional Drive sync is configured.
const driveSync = driveSyncConfigured(loadEnv('production', ROOT, 'VITE_'));
if (!index.includes(`content="${buildCsp(driveSync)}"`)) errors.push(`index.html CSP differs from scripts/csp.ts (drive sync ${driveSync ? 'on' : 'off'})`);

// Drive sync is lazy: none of it (nor the Google script URL) may be in the entry bundle.
for (const m of index.matchAll(/<script[^>]+src="\/(assets\/[^"]+\.js)"/g)) {
  const js = fs.readFileSync(path.join(DIST, m[1]), 'utf8');
  for (const bad of ['accounts.google.com', 'googleapis.com', 'appDataFolder']) if (js.includes(bad)) errors.push(`entry bundle ${m[1]} contains "${bad}" (Drive sync must stay lazy)`);
}

if (errors.length) {
  console.error(`[verify-dist] ${errors.length} problem(s):\n  - ${errors.join('\n  - ')}`);
  process.exit(1);
}
console.log('[verify-dist] ok');
