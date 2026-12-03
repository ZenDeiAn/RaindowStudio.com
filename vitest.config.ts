import path from 'node:path';
import { defineConfig } from 'vitest/config';

// Unit tests only cover pure helpers, so the content/Tailwind plugins from vite.config.ts are not loaded.
export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  test: { include: ['tests/**/*.test.ts', 'src/**/*.test.ts'], environment: 'node' },
});
