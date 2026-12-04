import { describe, expect, it } from 'vitest';
import { buildCsp, driveSyncConfigured } from '../scripts/csp';

const directive = (csp: string, name: string) => csp.split('; ').find((d) => d.startsWith(`${name} `)) ?? '';

describe('production CSP', () => {
  it('without a Drive client ID it is exactly the original policy', () => {
    expect(buildCsp(false)).toBe(
      "default-src 'self'; script-src 'self' https://gc.zgo.at; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://i.ytimg.com; font-src 'self' data:; connect-src 'self' https://*.goatcounter.com; media-src 'self' blob:; worker-src 'self' blob:; frame-src https://www.youtube-nocookie.com; object-src 'none'; base-uri 'self'; form-action 'self' mailto:; upgrade-insecure-requests",
    );
  });

  it('with Drive sync it adds only the Google endpoints', () => {
    const csp = buildCsp(true);
    expect(directive(csp, 'script-src')).toBe("script-src 'self' https://gc.zgo.at https://accounts.google.com/gsi/client");
    expect(directive(csp, 'connect-src')).toBe("connect-src 'self' https://*.goatcounter.com https://accounts.google.com/gsi/ https://www.googleapis.com https://oauth2.googleapis.com");
    expect(directive(csp, 'frame-src')).toBe('frame-src https://www.youtube-nocookie.com https://accounts.google.com');
    expect(directive(csp, 'default-src')).toBe("default-src 'self'");
    expect(directive(csp, 'img-src')).toBe(directive(buildCsp(false), 'img-src'));
  });

  it('detects the client ID like Vite does', () => {
    expect(driveSyncConfigured({})).toBe(false);
    expect(driveSyncConfigured({ VITE_GOOGLE_CLIENT_ID: '  ' })).toBe(false);
    expect(driveSyncConfigured({ VITE_GOOGLE_CLIENT_ID: '123.apps.googleusercontent.com' })).toBe(true);
  });
});
