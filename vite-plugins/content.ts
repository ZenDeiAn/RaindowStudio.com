// Vite plugin exposing the content pipeline to the app:
//   virtual:posts          → PostMeta[] (small; used by home + blog list)
//   virtual:search-docs    → SearchDoc[] (import() lazily — becomes its own chunk)
//   virtual:gallery-latest → { photos, total, albums } for the home page
//   virtual:search-photos  → PhotoSearchDoc[] (gallery photos with a place, tags or caption; lazy chunk)
//   /content/posts/<slug>/<lang>.md → { html, toc, images } (one lazy chunk per post version)
// Dev server only (owner tools on /gallery):
//   POST /__deian/gallery-order saves the gallery display order;
//   POST /__deian/gallery-meta  saves photo info (takenAt, place, tags, caption).
import { readFileSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import type { Plugin, ViteDevServer } from 'vite';
import { ContentError, MEDIA_DIR, POSTS_DIR, buildSearchDocs, listPostFiles, loadManifest, loadPosts, renderPost } from './content-core.ts';
import { hasCustomOrder, orderPhotos } from '../src/lib/gallery-order.ts';
import { GALLERY_META_ENDPOINT, applyMetaUpdates, validateMetaBody } from '../src/lib/gallery-meta-edit.ts';
import type { Lang, MediaManifest, PhotoSearchDoc } from '../src/lib/types.ts';

const VIRTUAL = ['virtual:posts', 'virtual:search-docs', 'virtual:gallery-latest', 'virtual:search-photos'] as const;
const RESOLVED = (id: string) => `\0${id}`;
const GALLERY_ORDER_ENDPOINT = '/__deian/gallery-order';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const isLocalHostname = (h: string) => LOCAL_HOSTS.has(h);
/** Only the owner's own machine: Host (and Origin, when sent) must be localhost. */
function isLocalRequest(req: IncomingMessage): boolean {
  try {
    if (!isLocalHostname(new URL(`http://${req.headers.host ?? ''}`).hostname)) return false;
    const origin = req.headers.origin;
    return !origin || isLocalHostname(new URL(origin).hostname);
  } catch {
    return false;
  }
}

function readBody(req: IncomingMessage, limit = 512 * 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('body too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  if (res.headersSent) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

/** Validate `{ order: string[] }` and write it into content/media/gallery.json (an empty list clears it). */
async function handleGalleryOrder(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'POST only' });
  if (!isLocalRequest(req)) return sendJson(res, 403, { ok: false, error: 'localhost only' });
  let body: unknown;
  try {
    body = JSON.parse(await readBody(req));
  } catch {
    return sendJson(res, 400, { ok: false, error: 'invalid JSON body' });
  }
  const order = typeof body === 'object' && body !== null ? (body as { order?: unknown }).order : undefined;
  if (!Array.isArray(order) || !order.every((x): x is string => typeof x === 'string')) {
    return sendJson(res, 400, { ok: false, error: '"order" must be an array of strings' });
  }
  const file = path.join(MEDIA_DIR, 'gallery.json');
  const manifest = JSON.parse(readFileSync(file, 'utf8')) as MediaManifest;
  const known = new Set(manifest.photos.map((p) => p.id));
  const unknown = order.filter((id) => !known.has(id));
  if (unknown.length) return sendJson(res, 400, { ok: false, error: `unknown photo id(s): ${unknown.slice(0, 5).join(', ')}` });
  if (new Set(order).size !== order.length) return sendJson(res, 400, { ok: false, error: 'duplicate photo ids' });

  if (order.length) manifest.order = order;
  else delete manifest.order;
  writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n');
  // The content watcher sees the change and sends one full reload.
  sendJson(res, 200, { ok: true });
}

/** Validate `{ updates: MetaUpdate[] }` and write only takenAt / place / tags / caption into content/media/gallery.json. */
async function handleGalleryMeta(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'POST only' });
  if (!isLocalRequest(req)) return sendJson(res, 403, { ok: false, error: 'localhost only' });
  let body: unknown;
  try {
    body = JSON.parse(await readBody(req, 2 * 1024 * 1024));
  } catch {
    return sendJson(res, 400, { ok: false, error: 'invalid JSON body' });
  }
  const file = path.join(MEDIA_DIR, 'gallery.json');
  const manifest = JSON.parse(readFileSync(file, 'utf8')) as MediaManifest;
  const v = validateMetaBody(body, new Set(manifest.photos.map((p) => p.id)));
  if (!v.ok) return sendJson(res, 400, { ok: false, error: v.error });
  const changed = applyMetaUpdates(manifest, v.updates);
  // nothing changed → leave the file (and its mtime) alone, so the dev server does not reload
  if (changed) writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n');
  sendJson(res, 200, { ok: true, changed });
}

export default function contentPlugin(): Plugin {
  let includeDrafts = false;
  let server: ViteDevServer | undefined;

  const fail = (err: unknown) => {
    if (err instanceof ContentError) {
      // Short, readable message instead of a stack trace
      const e = new Error(`\n\n[content] ${err.message}\n`);
      e.stack = '';
      throw e;
    }
    throw err;
  };

  return {
    name: 'deian-content',
    enforce: 'pre',

    configResolved(config) {
      includeDrafts = config.command === 'serve' || process.env.SHOW_DRAFTS === '1';
    },

    configureServer(s) {
      server = s;
      s.watcher.add([POSTS_DIR, MEDIA_DIR]);
      const reload = (file: string) => {
        const f = file.replace(/\\/g, '/');
        if (!f.includes('/content/posts/') && !f.includes('/content/media/')) return;
        for (const id of VIRTUAL) {
          const mod = s.moduleGraph.getModuleById(RESOLVED(id));
          if (mod) s.moduleGraph.invalidateModule(mod);
        }
        s.ws.send({ type: 'full-reload' });
      };
      s.watcher.on('add', reload);
      s.watcher.on('unlink', reload);
      s.watcher.on('change', reload);

      s.middlewares.use(GALLERY_ORDER_ENDPOINT, (req, res) => {
        handleGalleryOrder(req, res).catch((err: unknown) => sendJson(res, 500, { ok: false, error: String(err) }));
      });
      s.middlewares.use(GALLERY_META_ENDPOINT, (req, res) => {
        handleGalleryMeta(req, res).catch((err: unknown) => sendJson(res, 500, { ok: false, error: String(err) }));
      });
    },

    resolveId(id) {
      if ((VIRTUAL as readonly string[]).includes(id)) return RESOLVED(id);
    },

    async load(id) {
      try {
        if (id === RESOLVED('virtual:posts')) {
          const { metas } = await loadPosts({ includeDrafts });
          return `export default ${JSON.stringify(metas)};`;
        }
        if (id === RESOLVED('virtual:search-docs')) {
          const docs = await buildSearchDocs(await loadPosts({ includeDrafts }));
          return `export default ${JSON.stringify(docs)};`;
        }
        if (id === RESOLVED('virtual:gallery-latest')) {
          const m = loadManifest('gallery');
          // Same order as the Gallery page; "featured" photos only jump ahead in date order.
          const photos = orderPhotos((m?.photos ?? []).filter((p) => !p.hidden), m?.order);
          const featured = hasCustomOrder(m?.order) ? [] : photos.filter((p) => p.featured);
          const latest = [...featured, ...photos.filter((p) => !featured.includes(p))].slice(0, 9);
          const albums = [...new Set(photos.map((p) => p.album))];
          return `export default ${JSON.stringify({ photos: latest, total: photos.length, albums })};`;
        }
        if (id === RESOLVED('virtual:search-photos')) {
          const docs: PhotoSearchDoc[] = (loadManifest('gallery')?.photos ?? [])
            .filter((p) => !p.hidden && (p.place || p.tags?.length || (p.caption && Object.values(p.caption).some(Boolean))))
            .map((p) => ({ id: p.id, takenAt: p.takenAt, place: p.place, tags: p.tags, caption: p.caption }));
          return `export default ${JSON.stringify(docs)};`;
        }
      } catch (err) {
        fail(err);
      }
    },

    async transform(code, id) {
      const file = id.split('?')[0].replace(/\\/g, '/');
      const m = file.match(/\/content\/posts\/([^/]+)\/(ko|en|zh)\.md$/);
      if (!m) return;
      try {
        const [, slug, lang] = m;
        const pf = listPostFiles().find((f) => f.slug === slug && f.lang === (lang as Lang));
        if (!pf) return { code: 'export default null;', map: null };
        if (pf.data.draft && !includeDrafts) return { code: 'export default null;', map: null };
        void code;
        const r = await renderPost(pf);
        return { code: `export default ${JSON.stringify({ html: r.html, toc: r.toc, images: r.images })};`, map: null };
      } catch (err) {
        fail(err);
      }
    },

    async buildStart() {
      // Fail fast with a readable error on invalid content, before bundling starts.
      try {
        await loadPosts({ includeDrafts });
      } catch (err) {
        fail(err);
      }
      if (!server) this.addWatchFile(path.join(POSTS_DIR));
    },
  };
}
