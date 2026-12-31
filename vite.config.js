// The dev server only: it serves the sandbox's pages as they are, with reload on save.
// There is nothing to bundle; `npm run build` copies the site into dist/ (see tools/build-site.mjs).
import { defineConfig } from 'vite';

export default defineConfig({
  server: { port: 5173, open: '/town.html' },
  preview: { port: 4173, open: '/town.html' },
  appType: 'mpa',
});
