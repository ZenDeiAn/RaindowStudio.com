import { LANGS, type Lang } from '@/lib/types';

export const LANG_STORAGE_KEY = 'deian:lang';

export function isLang(v: unknown): v is Lang {
  return typeof v === 'string' && (LANGS as readonly string[]).includes(v);
}

/**
 * UI language: ?lang= → saved choice → first browser language that is ko / zh / en → Korean.
 * (public/theme-init.js applies the same rule before first paint — keep both in sync.)
 */
export function detectLang(input: { search?: string; stored?: string | null; languages?: readonly string[] }): Lang {
  const q = new URLSearchParams(input.search ?? '').get('lang');
  if (isLang(q)) return q;
  if (isLang(input.stored)) return input.stored;
  for (const raw of input.languages ?? []) {
    const l = raw.toLowerCase();
    if (l.startsWith('ko')) return 'ko';
    if (l.startsWith('zh')) return 'zh';
    if (l.startsWith('en')) return 'en';
  }
  return 'ko';
}

/** Which version of a post to show: requested → ko → en → zh (first that exists). */
export function pickLang(available: readonly Lang[], wanted: Lang): Lang {
  if (available.includes(wanted)) return wanted;
  for (const l of LANGS) if (available.includes(l)) return l;
  return wanted;
}
