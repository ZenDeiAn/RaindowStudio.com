import { useEffect, useState, useSyncExternalStore } from 'react';
import { site } from '../../content/site';
import type { Lang } from './types';

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export const useReducedMotion = () => useMediaQuery('(prefers-reduced-motion: reduce)');

/** Current time, re-rendered every `ms` (paused while the tab is hidden). */
export function useNow(ms = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let id: number | undefined;
    const start = () => {
      setNow(new Date());
      id = window.setInterval(() => setNow(new Date()), ms);
    };
    const stop = () => window.clearInterval(id);
    const vis = () => (document.hidden ? stop() : start());
    start();
    document.addEventListener('visibilitychange', vis);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', vis);
    };
  }, [ms]);
  return now;
}

/** Sets document.title and the meta description for client-side navigation. */
export function usePageMeta(title: string | null, description?: string, lang?: Lang) {
  useEffect(() => {
    document.title = title ? `${title} · ${site.brand}` : `${site.brand} · 대안 · 大安`;
    const desc = description ?? (lang ? site.description[lang] : undefined);
    if (desc) document.querySelector('meta[name="description"]')?.setAttribute('content', desc);
  }, [title, description, lang]);
}

/** Wall-clock parts in the site's time zone (Asia/Seoul). */
export function zonedParts(d: Date, timeZone = site.timezone) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { h: get('hour'), m: get('minute'), s: get('second') };
}
