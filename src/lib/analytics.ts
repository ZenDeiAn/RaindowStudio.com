// GoatCounter (free, cookie-less). Enabled only when content/site.ts → analytics.goatcounter is set.
import { site } from '../../content/site';

const code: string = site.analytics.goatcounter;
export const analyticsEnabled = code.length > 0;
let injected = false;

export function initAnalytics() {
  if (!analyticsEnabled || injected || location.hostname === 'localhost') return;
  injected = true;
  window.goatcounter = { ...(window.goatcounter ?? {}), no_onload: true } as Window['goatcounter'];
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://gc.zgo.at/count.js';
  s.dataset.goatcounter = `https://${code}.goatcounter.com/count`;
  s.onload = () => trackPage();
  document.head.append(s);
}

export function trackPage(path = location.pathname) {
  if (!analyticsEnabled) return;
  window.goatcounter?.count?.({ path, title: document.title });
}

/** Public view counter (needs "Allow adding visitor counts on your website" in GoatCounter settings). */
export async function fetchViews(path: string): Promise<string | null> {
  if (!analyticsEnabled) return null;
  try {
    const res = await fetch(`https://${code}.goatcounter.com/counter/${encodeURIComponent(path)}.json`);
    if (!res.ok) return null;
    const json = (await res.json()) as { count?: string };
    return json.count ?? null;
  } catch {
    return null;
  }
}
