import { isRouteErrorResponse, useRouteError } from 'react-router-dom';
import NotFound from '@/pages/NotFound';

/** Shown when a route throws. A failed lazy chunk usually means a new deploy went live → reload once. */
export function RouteError() {
  const err = useRouteError();
  if (isRouteErrorResponse(err) && err.status === 404) return <NotFound />;
  const msg = err instanceof Error ? err.message : String(err);
  if (/Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(msg)) {
    const k = 'deian:reloaded';
    if (!sessionStorage.getItem(k)) {
      sessionStorage.setItem(k, '1');
      location.reload();
      return null;
    }
  }
  return (
    <div className="wrap nf" style={{ minHeight: '100vh' }}>
      <div>
        <div className="code glitch" data-text="ERR">
          ERR
        </div>
        <p className="lbl-mono">{msg}</p>
        <a className="btn btn-primary" href="/">
          ↻ Home
        </a>
      </div>
    </div>
  );
}
