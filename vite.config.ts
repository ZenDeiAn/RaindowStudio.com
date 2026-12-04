import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { buildCsp, driveSyncConfigured } from './scripts/csp.ts';
import contentPlugin from './vite-plugins/content.ts';

/** Content-Security-Policy, production only (the dev server injects inline scripts). See scripts/csp.ts. */
function csp(driveSync: boolean): Plugin {
  const CSP = buildCsp(driveSync);
  return {
    name: 'deian-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`);
    },
  };
}

export default defineConfig(({ mode }) => ({
  // Google entries only when the optional Drive sync has a client ID (VITE_GOOGLE_CLIENT_ID, env or .env.local)
  plugins: [contentPlugin(), react(), tailwindcss(), csp(driveSyncConfigured(loadEnv(mode, __dirname, 'VITE_')))],
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') },
  },
  server: { port: 3000 },
  build: {
    target: 'es2022',
    cssCodeSplit: true,
    assetsInlineLimit: 2048,
  },
}));
