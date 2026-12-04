/**
 * Content-Security-Policy for production builds (used by vite.config.ts, checked by verify-dist.ts).
 *
 * The Google entries are added only when the optional Drive sync of /widgets tools is configured
 * (VITE_GOOGLE_CLIENT_ID, see docs/google-drive-sync.md):
 *   - Google Identity Services script, stylesheet and endpoints, as listed in
 *     https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid#content_security_policy
 *   - www.googleapis.com: Drive REST API (appDataFolder file) and its upload endpoint
 *   - oauth2.googleapis.com: token revoke on "Disconnect"
 */
export const GOOGLE_CSP = {
  script: 'https://accounts.google.com/gsi/client',
  style: 'https://accounts.google.com/gsi/style',
  connect: 'https://accounts.google.com/gsi/ https://www.googleapis.com https://oauth2.googleapis.com',
  frame: 'https://accounts.google.com',
} as const;

export function buildCsp(driveSync: boolean): string {
  const g = (s: string) => (driveSync ? ` ${s}` : '');
  return [
    "default-src 'self'",
    `script-src 'self' https://gc.zgo.at${g(GOOGLE_CSP.script)}`,
    `style-src 'self' 'unsafe-inline'${g(GOOGLE_CSP.style)}`,
    "img-src 'self' data: blob: https://i.ytimg.com",
    "font-src 'self' data:",
    `connect-src 'self' https://*.goatcounter.com${g(GOOGLE_CSP.connect)}`,
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    `frame-src https://www.youtube-nocookie.com${g(GOOGLE_CSP.frame)}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' mailto:",
    'upgrade-insecure-requests',
  ].join('; ');
}

/** Is Drive sync configured for this build? Same env resolution as Vite (process env + .env files). */
export function driveSyncConfigured(env: Record<string, string | undefined>): boolean {
  return !!env.VITE_GOOGLE_CLIENT_ID?.trim();
}
