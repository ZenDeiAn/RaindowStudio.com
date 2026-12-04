// Google Identity Services token client, loaded on demand from accounts.google.com.
// GIS's token model always shows a Google popup, so a token can only be requested from a click:
// the engine never calls request() on its own (no surprise or looping popups).

export interface Token {
  access_token: string;
  /** ms epoch */
  exp: number;
}

export type TokenErrorCode = 'popup' | 'closed' | 'denied' | 'unknown';
export class TokenError extends Error {
  constructor(readonly code: TokenErrorCode) {
    super(`token: ${code}`);
    this.name = 'TokenError';
  }
}

export interface TokenProvider {
  /** load the GIS script ahead of a click so the popup opens inside the user gesture */
  preload(): Promise<void>;
  request(opts: { prompt: '' | 'select_account' | 'consent'; hint?: string }): Promise<Token>;
  revoke(accessToken: string): Promise<void>;
}

// ── the tiny slice of the GIS API we use
interface TokenResponse {
  access_token?: string;
  expires_in?: number | string;
  scope?: string;
  error?: string;
}
interface TokenClient {
  requestAccessToken(o?: { prompt?: string; login_hint?: string }): void;
}
interface Gis {
  accounts: {
    oauth2: {
      initTokenClient(cfg: {
        client_id: string;
        scope: string;
        prompt?: string;
        callback: (r: TokenResponse) => void;
        error_callback?: (e: { type: string }) => void;
      }): TokenClient;
      hasGrantedAllScopes(r: TokenResponse, ...scopes: string[]): boolean;
      revoke(token: string, done?: () => void): void;
    };
  };
}

const SRC = 'https://accounts.google.com/gsi/client';
let loading: Promise<Gis> | null = null;

function gis(): Gis | undefined {
  return (window as unknown as { google?: Gis }).google;
}

export function loadGis(): Promise<Gis> {
  const ready = gis();
  if (ready?.accounts?.oauth2) return Promise.resolve(ready);
  loading ??= new Promise<Gis>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SRC;
    s.async = true;
    s.onload = () => {
      const g = gis();
      if (g?.accounts?.oauth2) resolve(g);
      else reject(new TokenError('unknown'));
    };
    s.onerror = () => {
      loading = null;
      s.remove();
      reject(new TokenError('unknown'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

export function createGisTokens(clientId: string, scope: string): TokenProvider {
  return {
    preload: () => loadGis().then(() => undefined),
    async request({ prompt, hint }) {
      const g = await loadGis();
      return new Promise<Token>((resolve, reject) => {
        const client = g.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope,
          prompt,
          callback: (r) => {
            if (r.error || !r.access_token) return reject(new TokenError(r.error === 'access_denied' ? 'denied' : 'unknown'));
            if (!g.accounts.oauth2.hasGrantedAllScopes(r, scope)) return reject(new TokenError('denied'));
            const secs = Number(r.expires_in) || 3600;
            resolve({ access_token: r.access_token, exp: Date.now() + secs * 1000 });
          },
          error_callback: (e) => reject(new TokenError(e.type === 'popup_failed_to_open' ? 'popup' : e.type === 'popup_closed' ? 'closed' : 'unknown')),
        });
        client.requestAccessToken(hint ? { prompt, login_hint: hint } : { prompt });
      });
    },
    async revoke(accessToken) {
      const g = await loadGis();
      await new Promise<void>((resolve) => {
        const t = setTimeout(resolve, 5000);
        g.accounts.oauth2.revoke(accessToken, () => {
          clearTimeout(t);
          resolve();
        });
      });
    },
  };
}
