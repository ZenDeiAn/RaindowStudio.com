import posts from 'virtual:posts';
import { pickLang } from '@/i18n/detect';
import type { Lang, PostBody, PostMeta, PostVersion } from '@/lib/types';

export const allPosts: PostMeta[] = posts;

const bodies = import.meta.glob<PostBody | null>('/content/posts/*/*.md', { import: 'default' });

export function findPost(slugOrLegacyId: string): { post?: PostMeta; redirect?: string } {
  const post = allPosts.find((p) => p.slug === slugOrLegacyId);
  if (post) return { post };
  const legacy = allPosts.find((p) => p.legacyIds.includes(slugOrLegacyId));
  return legacy ? { redirect: legacy.slug } : {};
}

/** The version to display for a UI language (with fallback), plus whether it is a fallback. */
export function versionFor(post: PostMeta, lang: Lang): { v: PostVersion; lang: Lang; fallback: boolean } {
  const l = pickLang(post.langs, lang);
  return { v: post.versions[l]!, lang: l, fallback: l !== lang };
}

export async function loadBody(slug: string, lang: Lang): Promise<PostBody | null> {
  const load = bodies[`/content/posts/${slug}/${lang}.md`];
  return load ? load() : null;
}

export function neighbours(slug: string): { newer?: PostMeta; older?: PostMeta } {
  const i = allPosts.findIndex((p) => p.slug === slug);
  return { newer: i > 0 ? allPosts[i - 1] : undefined, older: i >= 0 ? allPosts[i + 1] : undefined };
}

export function allTags(): { tag: string; n: number }[] {
  const m = new Map<string, number>();
  for (const p of allPosts) for (const t of p.tags) m.set(t, (m.get(t) ?? 0) + 1);
  return [...m].map(([tag, n]) => ({ tag, n })).sort((a, b) => b.n - a.n || a.tag.localeCompare(b.tag));
}
