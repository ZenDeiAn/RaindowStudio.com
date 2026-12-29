// Node-only content core: reads Markdown posts + media manifests, validates frontmatter,
// renders Markdown to HTML at build time. Used by the Vite plugin and by scripts/postbuild.ts.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import rehypeShiki from '@shikijs/rehype';
import matter from 'gray-matter';
import type { Element, ElementContent, Root as HastRoot } from 'hast';
import { toString as hastToString } from 'hast-util-to-string';
import type { Root as MdastRoot, Paragraph, Text } from 'mdast';
import rehypeSlug from 'rehype-slug';
import rehypeStringify from 'rehype-stringify';
import remarkDirective from 'remark-directive';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { SKIP, visit } from 'unist-util-visit';
import type { VFile } from 'vfile';
import { z } from 'zod';
import { slugKey } from '../scripts/media-lib.ts';
import {
  GEAR_ICONS,
  LANGS,
  POST_CATEGORIES,
  type Lang,
  type MediaManifest,
  type Photo,
  type PostBody,
  type PostMeta,
  type SearchDoc,
  type TocItem,
} from '../src/lib/types.ts';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const POSTS_DIR = path.join(ROOT, 'content/posts');
export const MEDIA_DIR = path.join(ROOT, 'content/media');

// ---------------------------------------------------------------- media
export function loadManifest(collection: string): MediaManifest | null {
  const file = path.join(MEDIA_DIR, `${collection}.json`);
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, 'utf8')) as MediaManifest;
}

export function findPhoto(manifest: MediaManifest | null, ref: string): Photo | undefined {
  if (!manifest) return undefined;
  const base = ref.split(/[\\/]/).pop() ?? ref;
  const key = slugKey(base);
  return manifest.photos.find((p) => p.key === key || p.id === base);
}

// ---------------------------------------------------------------- frontmatter
const dateLike = z
  .union([z.string(), z.date()])
  .transform((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v.trim()))
  .refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v), 'must be a date like 2025-12-05');

const frontmatterSchema = z
  .object({
    title: z.string().min(1, 'title is required'),
    summary: z.string().min(1, 'summary is required'),
    date: dateLike.optional(),
    updated: dateLike.optional(),
    category: z.enum(POST_CATEGORIES).optional(),
    tags: z.array(z.union([z.string(), z.number()]).transform(String)).optional(),
    cover: z.string().optional(),
    draft: z.boolean().optional(),
    layout: z.enum(['case']).optional(),
    facts: z.array(z.object({ label: z.string().min(1), value: z.string().min(1) }).strict()).optional(),
    gear: z.array(z.object({ icon: z.enum(GEAR_ICONS), name: z.string().min(1), note: z.string().optional() }).strict()).optional(),
    gearLabel: z.string().min(1).optional(),
    links: z.array(z.object({ label: z.string().min(1), href: z.string().regex(/^https:\/\//, 'must start with https://') }).strict()).optional(),
    legacyIds: z.array(z.union([z.string(), z.number()]).transform(String)).optional(),
  })
  .strict();

export type Frontmatter = z.infer<typeof frontmatterSchema>;

export interface PostFile {
  slug: string;
  lang: Lang;
  file: string;
  data: Frontmatter;
  body: string;
}

export class ContentError extends Error {}

function readPostFile(slug: string, lang: Lang, file: string): PostFile {
  const raw = readFileSync(file, 'utf8');
  const parsed = matter(raw);
  const result = frontmatterSchema.safeParse(parsed.data);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`).join('\n');
    throw new ContentError(`Invalid frontmatter in ${path.relative(ROOT, file)}:\n${issues}`);
  }
  return { slug, lang, file, data: result.data, body: parsed.content };
}

export function listPostFiles(): PostFile[] {
  if (!existsSync(POSTS_DIR)) return [];
  const out: PostFile[] = [];
  for (const slug of readdirSync(POSTS_DIR)) {
    const dir = path.join(POSTS_DIR, slug);
    if (!statSync(dir).isDirectory() || slug.startsWith('_')) continue;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      throw new ContentError(`Post folder "${slug}" must be lowercase letters, digits and dashes (it becomes the URL).`);
    }
    for (const lang of LANGS) {
      const file = path.join(dir, `${lang}.md`);
      if (existsSync(file)) out.push(readPostFile(slug, lang, file));
    }
  }
  return out;
}

// ---------------------------------------------------------------- reading time / text
const CJK = /[ㄱ-ㆎ가-힣㐀-鿿豈-﫿]/g;
export function readingMinutes(text: string): number {
  const cjk = (text.match(CJK) ?? []).length;
  const words = text.replace(CJK, ' ').split(/\s+/).filter((w) => /[a-z0-9]/i.test(w)).length;
  return Math.max(1, Math.round(cjk / 500 + words / 200));
}

// ---------------------------------------------------------------- markdown
interface RenderData {
  slug: string;
  layout?: string;
  manifest: MediaManifest | null;
  source: string;
  toc?: TocItem[];
  images?: Photo[];
  text?: string;
}

const CONTAINERS: Record<string, string> = {
  gallery: 'md-gallery',
  note: 'md-callout md-note',
  warn: 'md-callout md-warn',
  // case-study blocks
  steps: 'md-steps', // wraps an ordered list: numbered process cards
  cta: 'md-cta', // closing call to action: :::cta[Big line] text + links
  fine: 'md-fine', // small print
  split: 'md-split', // text beside one picture: :::split (picture right) or :::split{.flip} (picture left)
  flow: 'md-flow', // animated workflow diagram, see rehypeFlow
};
/** :::split{.flip} */
const SPLIT_STYLES = new Set(['flip']);
/** :::gallery{.mood} etc: named layouts for the case-study galleries */
const GALLERY_STYLES = new Set(['mood', 'products', 'posters', 'flow', 'shots']);
/** ::video[Caption]{src=ad poster=shot-1} → public/video/<slug>/ad.mp4, poster from the post's photo collection */
export const VIDEO_DIR = path.join(ROOT, 'public/video');

/** :::gallery / :::note / :::warn / :::steps / :::cta / :::fine containers and the ::video leaf; unknown directives fall back to plain text. */
function remarkContainers() {
  return (tree: MdastRoot) => {
    visit(tree, (node, index, parent) => {
      if (node.type === 'containerDirective') {
        const cls = CONTAINERS[node.name];
        if (!cls) return;
        const data = (node.data ??= {});
        const allowed = node.name === 'gallery' ? GALLERY_STYLES : node.name === 'split' ? SPLIT_STYLES : null;
        const extra = allowed ? (node.attributes?.class ?? '').split(/\s+/).filter((c) => allowed.has(c)) : [];
        data.hName = 'div';
        data.hProperties = { className: [...cls.split(' '), ...extra] };
        // :::flow[Title]{ai="AI tools" tool="Other tools"}: legend labels
        if (node.name === 'flow') Object.assign(data.hProperties, { dataAi: node.attributes?.ai ?? 'AI', dataTool: node.attributes?.tool ?? '' });
        // :::note[Title] → first paragraph flagged as directiveLabel
        const first = node.children[0] as Paragraph | undefined;
        if (first?.type === 'paragraph' && (first.data as { directiveLabel?: boolean } | undefined)?.directiveLabel) {
          first.data = { ...first.data, hName: 'p', hProperties: { className: ['md-callout-title'] } };
        }
        return;
      }
      if (node.type === 'leafDirective' && node.name === 'video') {
        // the label stays as the caption; rehypePostVideos builds the player
        const data = (node.data ??= {});
        data.hName = 'figure';
        data.hProperties = { className: ['md-video'], dataSrc: node.attributes?.src ?? '', dataPoster: node.attributes?.poster ?? '' };
        return;
      }
      if ((node.type === 'textDirective' || node.type === 'leafDirective') && parent && index !== undefined) {
        // e.g. "Note:something" or "12:30" must stay text
        const text: Text = { type: 'text', value: `${node.type === 'leafDirective' ? '::' : ':'}${node.name}` };
        const children = (node.children ?? []) as Text[];
        parent.children.splice(index, 1, text, ...(children as never[]));
        return [SKIP, index + 1];
      }
    });
  };
}

function isElement<T extends string>(n: unknown, tag?: T): n is Element & { tagName: T } {
  return !!n && (n as Element).type === 'element' && (!tag || (n as Element).tagName === tag);
}

function srcsetAttr(p: Photo) {
  return p.srcset.map((s) => `${s.src} ${s.w}w`).join(', ');
}

function pickSrc(p: Photo, target = 960) {
  return [...p.srcset].sort((a, b) => Math.abs(a.w - target) - Math.abs(b.w - target))[0].src;
}

/** pixel size from the GIF header; null when the file is missing or not a GIF */
export function gifSize(file: string): { width: number; height: number } | null {
  if (!existsSync(file)) return null;
  const head = readFileSync(file).subarray(0, 10);
  if (head.length < 10 || head.toString('latin1', 0, 3) !== 'GIF') return null;
  return { width: head.readUInt16LE(6), height: head.readUInt16LE(8) };
}

function rehypePostImages() {
  return (tree: HastRoot, file: VFile) => {
    const data = file.data as unknown as RenderData;
    const images: Photo[] = [];

    const upgrade = (img: Element) => {
      const src = String(img.properties.src ?? '');
      if (/^(https?:)?\/\//.test(src) || src.startsWith('/') || src.startsWith('data:')) {
        img.properties.loading = 'lazy';
        img.properties.decoding = 'async';
        // an animated GIF from public/ (the photo pipeline would flatten it): give it its real size, like a photo
        if (/^\/[^/].*\.gif$/i.test(src)) {
          const size = gifSize(path.join(ROOT, 'public', src));
          if (!size) throw new ContentError(`${data.source}: GIF "${src}" was not found.\n  → Put the file at public${src}`);
          Object.assign(img.properties, { width: size.width, height: size.height, style: `--ar:${(size.width / size.height).toFixed(4)}` });
        }
        return;
      }
      const photo = findPhoto(data.manifest, src);
      if (!photo) {
        throw new ContentError(
          `Image "${src}" in ${data.source} was not found in content/media/posts/${data.slug}.json.\n` +
            `  → Add the photo to the collection in media.config.ts and run "npm run photos".`,
        );
      }
      images.push(photo);
      const alt = String(img.properties.alt ?? '');
      // a "cutout" picture (key contains "cutout") has transparent parts: no placeholder colour behind it
      const cutout = /(^|-)cutout(-|$)/.test(src);
      img.properties = {
        src: pickSrc(photo),
        srcSet: srcsetAttr(photo),
        sizes: '(max-width: 820px) 100vw, 760px',
        width: photo.width,
        height: photo.height,
        alt,
        loading: 'lazy',
        decoding: 'async',
        className: cutout ? ['md-img', 'cutout'] : ['md-img'],
        dataPhotoId: photo.id,
        style: `--ar:${(photo.width / photo.height).toFixed(4)}` + (cutout ? '' : `;background-color:${photo.color};background-image:url(${photo.lqip})`),
        ...(img.properties.title ? { title: img.properties.title } : {}),
      };
    };

    const figureFor = (child: Element): Element => {
      const img = isElement(child, 'img') ? child : (child.children.find((c) => isElement(c, 'img')) as Element);
      const caption = img?.properties.title ? String(img.properties.title) : '';
      if (img) delete img.properties.title;
      const kids: ElementContent[] = [child];
      if (caption) kids.push({ type: 'element', tagName: 'figcaption', properties: {}, children: [{ type: 'text', value: caption }] });
      // orientation lets a gallery lay landscape and portrait pictures out differently
      const w = Number(img?.properties.width), h = Number(img?.properties.height);
      const shape = w && h ? (w > h * 1.1 ? 'land' : h > w * 1.1 ? 'port' : 'sq') : null;
      return { type: 'element', tagName: 'figure', properties: { className: shape ? ['md-figure', shape] : ['md-figure'] }, children: kids };
    };

    visit(tree, 'element', (node, index, parent) => {
      // gallery container: flatten every image into figures
      if (node.tagName === 'div' && (node.properties.className as string[] | undefined)?.includes('md-gallery')) {
        const found: Element[] = [];
        visit(node, 'element', (n) => {
          if (n.tagName === 'img') found.push(n);
        });
        found.forEach(upgrade);
        node.children = found.map((img) => figureFor(img));
        return SKIP;
      }
      if (node.tagName === 'img') {
        upgrade(node);
        return;
      }
      // a paragraph that only holds one image (optionally wrapped in a link) becomes a <figure>
      if (node.tagName === 'p' && parent && index !== undefined) {
        const meaningful = node.children.filter((c) => !(c.type === 'text' && !c.value.trim()));
        const only = meaningful[0];
        if (meaningful.length === 1 && (isElement(only, 'img') || (isElement(only, 'a') && only.children.some((c) => isElement(c, 'img'))))) {
          visit(only, 'element', (n) => {
            if (n.tagName === 'img') upgrade(n);
          });
          parent.children[index] = figureFor(only as Element);
          return SKIP;
        }
      }
    });
    data.images = images;
  };
}

/** ::video → <figure class="md-video"><video controls poster=…><figcaption>. The file and the poster are checked at build time. */
function rehypePostVideos() {
  return (tree: HastRoot, file: VFile) => {
    const data = file.data as unknown as RenderData;
    visit(tree, 'element', (node) => {
      if (node.tagName !== 'figure' || !(node.properties.className as string[] | undefined)?.includes('md-video')) return;
      const name = String(node.properties.dataSrc ?? '');
      const posterRef = String(node.properties.dataPoster ?? '');
      if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) {
        throw new ContentError(`${data.source}: ::video needs src="name" (lowercase letters, digits, "-"), e.g. ::video[Caption]{src=ad poster=shot-1}`);
      }
      if (!existsSync(path.join(VIDEO_DIR, data.slug, `${name}.mp4`))) {
        throw new ContentError(`${data.source}: video "${name}" not found.\n  → Put the file at public/video/${data.slug}/${name}.mp4`);
      }
      const poster = findPhoto(data.manifest, posterRef);
      if (!poster) {
        throw new ContentError(
          `${data.source}: ::video poster "${posterRef}" was not found in content/media/posts/${data.slug}.json.\n` +
            `  → Add a still frame to the collection in media.config.ts and run "npm run photos".`,
        );
      }
      const caption = node.children.filter((c) => !(c.type === 'text' && !c.value.trim()));
      const shape = poster.width > poster.height * 1.1 ? 'land' : poster.height > poster.width * 1.1 ? 'port' : 'sq';
      node.properties = { className: ['md-video', shape] };
      node.children = [
        {
          type: 'element',
          tagName: 'video',
          properties: {
            controls: true,
            playsInline: true,
            preload: 'metadata',
            poster: pickSrc(poster, 960),
            width: poster.width,
            height: poster.height,
            style: `--ar:${(poster.width / poster.height).toFixed(4)};aspect-ratio:${poster.width}/${poster.height};background-color:${poster.color}`,
          },
          children: [{ type: 'element', tagName: 'source', properties: { src: `/video/${data.slug}/${name}.mp4`, type: 'video/mp4' }, children: [] }],
        },
        ...(caption.length ? [{ type: 'element', tagName: 'figcaption', properties: {}, children: caption } as Element] : []),
      ];
      return SKIP;
    });
  };
}

/**
 * :::flow[Title]{ai="AI tools" tool="Other tools"} → animated workflow diagram (styles in case.css).
 *   - 🙋 **Me** what I do          ← bullet list: roles; the first is drawn above the stages, the rest below
 *   1. **Plan** what happens `ai:Claude Code` `Unity`   ← numbered list: stages; `ai:` marks an AI tool
 */
function rehypeFlow() {
  const el = (tagName: string, className: string[] | null, children: ElementContent[], extra: Record<string, unknown> = {}): Element => ({
    type: 'element',
    tagName,
    properties: { ...(className ? { className } : {}), ...extra },
    children,
  });
  const txt = (value: string): ElementContent => ({ type: 'text', value });
  const tool = (label: string, ai: boolean) => el('span', ai ? ['flow-tool', 'ai'] : ['flow-tool'], [txt(label)]);
  // an emoji the site already ships as Fluent art (content/generated/emoji.json) becomes that picture;
  // animated ones show their still frame with prefers-reduced-motion
  const emojiFile = path.join(ROOT, 'content/generated/emoji.json');
  const emoji = existsSync(emojiFile) ? (JSON.parse(readFileSync(emojiFile, 'utf8')) as Record<string, { anim: boolean; char: string }>) : {};
  const byChar = new Map(Object.entries(emoji).map(([id, m]) => [m.char.replace(/️/g, ''), { id, ...m }]));
  const fluent = (nodes: ElementContent[]): ElementContent[] => {
    const only = nodes.length === 1 && nodes[0].type === 'text' ? nodes[0].value.trim().replace(/️/g, '') : '';
    const m = only ? byChar.get(only) : undefined;
    if (!m) return nodes;
    const img = el('img', ['flow-emo'], [], { src: `/emoji/${m.id}.webp`, alt: '', width: 80, height: 80, decoding: 'async' });
    return [m.anim ? el('picture', null, [el('source', null, [], { media: '(prefers-reduced-motion: reduce)', srcSet: `/emoji/${m.id}.still.webp` }), img]) : img];
  };

  /** li → icon (anything before the first <strong>), name, text, tools */
  const parts = (li: Element) => {
    const flat = li.children.flatMap((c) => (isElement(c, 'p') ? c.children : [c]));
    const lead: ElementContent[] = [], text: ElementContent[] = [], tools: Element[] = [];
    let name: ElementContent[] | null = null;
    for (const c of flat) {
      if (isElement(c, 'code')) {
        const raw = hastToString(c).trim();
        tools.push(tool(raw.replace(/^ai:\s*/, ''), raw.startsWith('ai:')));
      } else if (!name && isElement(c, 'strong')) name = c.children;
      else (name ? text : lead).push(c);
    }
    const trim = (list: ElementContent[]) => {
      const first = list[0], last = list[list.length - 1];
      if (first?.type === 'text') first.value = first.value.trimStart();
      if (last?.type === 'text') last.value = last.value.trimEnd();
      return list.filter((c) => !(c.type === 'text' && !c.value));
    };
    return { lead: trim(lead), name: name ?? [], text: trim(text), tools };
  };

  return (tree: HastRoot, file: VFile) => {
    const data = file.data as unknown as RenderData;
    visit(tree, 'element', (node) => {
      const cls = (node.properties.className as string[] | undefined) ?? [];
      if (node.tagName !== 'div' || !cls.includes('md-flow')) return;
      const kids = node.children.filter((c): c is Element => isElement(c));
      const title = kids.find((c) => ((c.properties.className as string[] | undefined) ?? []).includes('md-callout-title'));
      const roles = kids.find((c) => c.tagName === 'ul');
      const stages = kids.find((c) => c.tagName === 'ol');
      if (!stages) throw new ContentError(`${data.source}: :::flow needs a numbered list of stages (1. **Name** text \`ai:Tool\`)`);
      const ai = String(node.properties.dataAi ?? 'AI'), other = String(node.properties.dataTool ?? '');

      const role = (li: Element, where: string) => {
        const p = parts(li);
        return el('div', ['flow-role', where], [
          ...(p.lead.length ? [el('span', ['flow-ico'], fluent(p.lead))] : []),
          el('span', ['flow-who'], p.name),
          el('span', ['flow-text'], p.text),
          ...(p.tools.length ? [el('span', ['flow-tools'], p.tools)] : []),
        ]);
      };
      const roleItems = (roles?.children ?? []).filter((c): c is Element => isElement(c, 'li'));
      const stageItems = stages.children.filter((c): c is Element => isElement(c, 'li'));

      node.properties = { className: ['md-flow'], style: `--n:${stageItems.length}` };
      node.children = [
        el('div', ['flow-head'], [
          ...(title ? [el('p', ['flow-title'], title.children)] : []),
          el('p', ['flow-legend'], [tool(ai, true), ...(other ? [tool(other, false)] : [])], { ariaHidden: 'true' }),
        ]),
        ...(roleItems[0] ? [role(roleItems[0], 'top')] : []),
        el(
          'ol',
          ['flow-stages'],
          stageItems.map((li, i) => {
            const p = parts(li);
            return el(
              'li',
              ['flow-stage'],
              [
                el('span', ['flow-node'], [txt(String(i + 1).padStart(2, '0'))], { ariaHidden: 'true' }),
                el('b', ['flow-name'], [...(p.lead.length ? [el('span', ['flow-ico'], fluent(p.lead))] : []), ...p.name]),
                ...(p.text.length ? [el('p', ['flow-text'], p.text)] : []),
                ...(p.tools.length ? [el('span', ['flow-tools'], p.tools)] : []),
              ],
              { style: `--i:${i}` },
            );
          }),
        ),
        ...roleItems.slice(1).map((li) => role(li, 'bottom')),
      ];
      return SKIP;
    });
  };
}

/** Case-study posts: mark blocks for the site's reveal-on-scroll (Layout.tsx animates every `.reveal`). */
function rehypeCaseMotion() {
  return (tree: HastRoot, file: VFile) => {
    if ((file.data as unknown as RenderData).layout !== 'case') return;
    const classes = (el: Element) => [(el.properties.className ?? []) as string[] | string].flat().map(String);
    const mark = (el: Element) => {
      el.properties.className = [...classes(el), 'reveal'];
    };
    for (const node of tree.children) {
      if (!isElement(node)) continue;
      const cls = classes(node);
      if (node.tagName === 'h2' || node.tagName === 'p' || ['md-cta', 'md-video', 'md-flow', 'md-split', 'md-figure'].some((c) => cls.includes(c))) mark(node);
      else if (cls.includes('md-gallery')) node.children.forEach((c) => isElement(c) && mark(c));
      else if (cls.includes('md-steps')) {
        visit(node, 'element', (n) => {
          if (n.tagName === 'li') mark(n);
        });
      }
    }
  };
}

function rehypeExternalLinks() {
  return (tree: HastRoot) => {
    visit(tree, 'element', (node) => {
      if (node.tagName !== 'a') return;
      const href = String(node.properties.href ?? '');
      if (/^https?:\/\//.test(href) && !href.includes('raindowstudio.com')) {
        node.properties.target = '_blank';
        node.properties.rel = ['noopener', 'noreferrer'];
      }
    });
  };
}

function rehypeCollect() {
  return (tree: HastRoot, file: VFile) => {
    const data = file.data as unknown as RenderData;
    const toc: TocItem[] = [];
    visit(tree, 'element', (node) => {
      if ((node.tagName === 'h2' || node.tagName === 'h3') && node.properties.id) {
        toc.push({ id: String(node.properties.id), text: hastToString(node), depth: node.tagName === 'h2' ? 2 : 3 });
      }
    });
    data.toc = toc;
    data.text = hastToString(tree).replace(/\s+/g, ' ').trim();
  };
}

let processorPromise: ReturnType<typeof createProcessor> | null = null;
function createProcessor() {
  return unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkDirective)
    .use(remarkContainers)
    .use(remarkRehype)
    .use(rehypeSlug)
    .use(rehypeShiki, {
      themes: { light: 'github-light', dark: 'github-dark-default' },
      defaultColor: false,
      fallbackLanguage: 'text',
      addLanguageClass: true,
    })
    .use(rehypePostVideos)
    .use(rehypePostImages)
    .use(rehypeFlow)
    .use(rehypeCaseMotion)
    .use(rehypeExternalLinks)
    .use(rehypeCollect)
    .use(rehypeStringify);
}

export interface Rendered extends PostBody {
  text: string;
}

const renderCache = new Map<string, Rendered>();

export async function renderPost(pf: PostFile): Promise<Rendered> {
  const manifest = loadManifest(`posts/${pf.slug}`);
  const cacheKey = `${pf.file}\n${pf.data.layout ?? ''}\n${pf.body}\n${manifest?.updatedAt ?? ''}`;
  const hit = renderCache.get(cacheKey);
  if (hit) return hit;
  processorPromise ??= createProcessor();
  const data: RenderData = { slug: pf.slug, layout: pf.data.layout, manifest, source: path.relative(ROOT, pf.file) };
  const file = await processorPromise.process({ value: pf.body, data: data as never });
  const out: Rendered = { html: String(file), toc: data.toc ?? [], images: data.images ?? [], text: data.text ?? '' };
  renderCache.set(cacheKey, out);
  return out;
}

// ---------------------------------------------------------------- posts index
export interface LoadedPosts {
  metas: PostMeta[];
  files: PostFile[];
}

export async function loadPosts({ includeDrafts }: { includeDrafts: boolean }): Promise<LoadedPosts> {
  const files = listPostFiles();
  const bySlug = new Map<string, PostFile[]>();
  for (const f of files) bySlug.set(f.slug, [...(bySlug.get(f.slug) ?? []), f]);

  const metas: PostMeta[] = [];
  for (const [slug, versions] of bySlug) {
    const base = versions[0]; // LANGS order: ko → en → zh
    const d = base.data;
    if (!d.date) throw new ContentError(`${path.relative(ROOT, base.file)}: "date" is required in the main language file.`);
    const draft = d.draft ?? false;
    if (draft && !includeDrafts) continue;

    let cover: Photo | undefined;
    if (d.cover) {
      cover = findPhoto(loadManifest(`posts/${slug}`), d.cover);
      if (!cover) throw new ContentError(`${path.relative(ROOT, base.file)}: cover "${d.cover}" not found in content/media/posts/${slug}.json`);
    }

    const meta: PostMeta = {
      slug,
      date: d.date,
      updated: d.updated,
      category: d.category ?? 'life',
      tags: d.tags ?? [],
      cover,
      draft,
      layout: d.layout,
      legacyIds: d.legacyIds ?? [],
      baseLang: base.lang,
      langs: versions.map((v) => v.lang),
      versions: {},
    };
    for (const v of versions) {
      const rendered = await renderPost(v);
      meta.versions[v.lang] = { lang: v.lang, title: v.data.title, summary: v.data.summary, readingMinutes: readingMinutes(rendered.text), facts: v.data.facts, gear: v.data.gear, gearLabel: v.data.gearLabel, links: v.data.links };
    }
    metas.push(meta);
  }
  metas.sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
  const visible = new Set(metas.map((m) => m.slug));
  return { metas, files: files.filter((f) => visible.has(f.slug)) };
}

export async function buildSearchDocs(loaded: LoadedPosts): Promise<SearchDoc[]> {
  const docs: SearchDoc[] = [];
  for (const f of loaded.files) {
    const meta = loaded.metas.find((m) => m.slug === f.slug)!;
    const r = await renderPost(f);
    docs.push({
      id: `${f.slug}:${f.lang}`,
      type: 'post',
      slug: f.slug,
      lang: f.lang,
      title: f.data.title,
      summary: f.data.summary,
      tags: meta.tags.join(' '),
      text: r.text.slice(0, 6000),
      date: meta.date,
    });
  }
  return docs;
}
