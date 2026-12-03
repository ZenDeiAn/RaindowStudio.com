import type { Config } from '@netlify/functions';

/**
 * Once a day, trigger a fresh production build so the YouTube tile picks up new
 * Storyforge uploads (scripts/youtube.ts runs at build time). ~1 min of build time
 * per day — well inside the free plan's 300 min/month.
 *
 * Setup (one-off): create a build hook in Site settings → Build & deploy → Build hooks,
 * then `netlify env:set BUILD_HOOK_URL <url>`. Without it this function does nothing.
 */
export default async () => {
  const hook = process.env.BUILD_HOOK_URL;
  if (!hook) {
    console.log('BUILD_HOOK_URL not set — skipping daily rebuild');
    return new Response('skipped', { status: 200 });
  }
  const res = await fetch(`${hook}?trigger_title=${encodeURIComponent('daily rebuild (YouTube feed)')}`, { method: 'POST' });
  console.log(`build hook → ${res.status}`);
  return new Response(res.ok ? 'ok' : 'failed', { status: res.ok ? 200 : 502 });
};

// 00:00 UTC = 09:00 KST
export const config: Config = { schedule: '0 0 * * *' };
