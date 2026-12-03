/**
 * Runs after `vite build`. The site stays a SPA, but crawlers and chat apps that
 * do not run JS still get a correct <head> per URL:
 *   - dist/<route>/index.html  — copy of dist/index.html with the SEO block swapped
 *   - dist/rss.xml (+ rss.ko/en/zh.xml), dist/sitemap.xml, dist/robots.txt
 * Head text uses the default language (ko) with en/zh fallback for posts.
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadPosts, ROOT } from '../vite-plugins/content-core';
import { site } from '../content/site';
import { ko } from '../src/i18n/ko';
import { WIDGETS } from '../src/widgets/meta';
import { LANGS, type Lang, type PostMeta } from '../src/lib/types';

const DIST = path.join(ROOT, 'dist');
const BASE = site.url.replace(/\/$/, '');
const DEFAULT_OG = `${BASE}/media/og-default.jpg`;
const includeDrafts = process.env.SHOW_DRAFTS === '1';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const abs = (p: string) => (p.startsWith('http') ? p : `${BASE}${p.startsWith('/') ? '' : '/'}${p}`);

interface Head {
  path: string; // "/blog/trap-it"
  title: string;
  description: string;
  image?: string;
  type?: 'website' | 'article';
  published?: string;
}

function headBlock(h: Head): string {
  const url = `${BASE}${h.path === '/' ? '/' : h.path}`;
  const img = h.image ? abs(h.image) : DEFAULT_OG;
  const lines = [
    `<title>${esc(h.title)}</title>`,
    `<meta name="description" content="${esc(h.description)}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:type" content="${h.type ?? 'website'}" />`,
    `<meta property="og:site_name" content="${esc(site.brand)}" />`,
    `<meta property="og:title" content="${esc(h.title)}" />`,
    `<meta property="og:description" content="${esc(h.description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${img}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ];
  if (h.published) lines.push(`<meta property="article:published_time" content="${h.published}" />`);
  return `<!--seo:start-->\n    ${lines.join('\n    ')}\n    <!--seo:end-->`;
}

const SEO_RE = /<!--seo:start-->[\s\S]*?<!--seo:end-->/;

function writeRoute(template: string, h: Head) {
  const html = template.replace(SEO_RE, headBlock(h));
  // "/blog/x" → blog/x.html: Netlify serves it at /blog/x with no trailing-slash redirect (canonical URLs have none).
  const out = h.path === '/' ? path.join(DIST, 'index.html') : path.join(DIST, `${h.path.slice(1)}.html`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
}

/** Best version for a reader of `lang`: requested → ko → en → zh. */
function pick(meta: PostMeta, lang: Lang = 'ko') {
  for (const l of [lang, 'ko', 'en', 'zh'] as Lang[]) if (meta.versions[l]) return meta.versions[l]!;
  throw new Error(`post ${meta.slug} has no versions`);
}

const titled = (t: string) => `${t} · ${site.brand}`;
const rfc822 = (d: string) => new Date(`${d}T09:00:00+09:00`).toUTCString();

function rss(posts: PostMeta[], lang: Lang | null): string {
  const l = lang ?? 'ko';
  const self = lang ? `${BASE}/rss.${lang}.xml` : `${BASE}/rss.xml`;
  const items = posts
    .filter((p) => !lang || p.versions[lang])
    .map((p) => {
      const v = pick(p, l);
      const link = `${BASE}/blog/${p.slug}${lang && lang !== 'ko' ? `?lang=${lang}` : ''}`;
      return [
        '    <item>',
        `      <title>${esc(v.title)}</title>`,
        `      <link>${link}</link>`,
        `      <guid isPermaLink="false">${BASE}/blog/${p.slug}#${v.lang}</guid>`,
        `      <pubDate>${rfc822(p.date)}</pubDate>`,
        `      <description>${esc(v.summary)}</description>`,
        `      <category>${p.category}</category>`,
        ...p.tags.map((t) => `      <category>${esc(t)}</category>`),
        '    </item>',
      ].join('\n');
    });
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${esc(site.brand)}${lang ? ` (${lang})` : ''}</title>
    <link>${BASE}/</link>
    <description>${esc(site.description[l])}</description>
    <language>${l === 'zh' ? 'zh-CN' : l}</language>
    <atom:link href="${self}" rel="self" type="application/rss+xml" />
${items.join('\n')}
  </channel>
</rss>
`;
}

function sitemap(entries: { path: string; lastmod?: string }[]): string {
  const urls = entries.map((e) => `  <url><loc>${BASE}${e.path}</loc>${e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : ''}</url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

async function main() {
  const t0 = Date.now();
  const template = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  if (!SEO_RE.test(template)) throw new Error('dist/index.html has no <!--seo:start--> block');

  const { metas } = await loadPosts({ includeDrafts });
  const desc = site.description.ko;

  const heads: Head[] = [
    { path: '/', title: `${site.brand} · 대안 · 大安`, description: desc },
    { path: '/blog', title: titled(ko.nav.blog), description: ko.blog.subtitle },
    { path: '/gallery', title: titled(ko.nav.gallery), description: ko.gallery.subtitle },
    { path: '/studio', title: titled(site.studio.name), description: ko.studio.subtitle },
    { path: '/about', title: titled(ko.nav.about), description: site.intro.ko },
    { path: '/widgets', title: titled(ko.nav.widgets), description: ko.widgets.subtitle },
    { path: '/search', title: titled(ko.nav.search), description: desc },
  ];
  for (const p of metas) {
    const v = pick(p);
    heads.push({ path: `/blog/${p.slug}`, title: titled(v.title), description: v.summary, image: p.cover?.og, type: 'article', published: p.date });
  }
  for (const w of WIDGETS) heads.push({ path: `/widgets/${w.id}`, title: titled(w.name.ko), description: w.desc.ko });

  // Write "/" last so the template we read stays pristine for the others.
  for (const h of [...heads.slice(1), heads[0]]) writeRoute(template, h);

  const published = metas.filter((m) => !m.draft);
  fs.writeFileSync(path.join(DIST, 'rss.xml'), rss(published, null));
  for (const l of LANGS) fs.writeFileSync(path.join(DIST, `rss.${l}.xml`), rss(published, l));

  const today = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(
    path.join(DIST, 'sitemap.xml'),
    sitemap(
      heads
        .filter((h) => h.path !== '/search' && !metas.some((m) => m.draft && h.path === `/blog/${m.slug}`))
        .map((h) => ({ path: h.path, lastmod: h.published ?? (h.path === '/' ? today : undefined) })),
    ),
  );
  fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /search\n\nSitemap: ${BASE}/sitemap.xml\n`);

  console.log(`[postbuild] ${heads.length} route heads, ${published.length} posts in RSS, sitemap + robots (${Date.now() - t0} ms)`);
}

main().catch((e) => {
  console.error('[postbuild]', e instanceof Error ? e.message : e);
  process.exit(1);
});
