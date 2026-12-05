import { defineConfig } from 'vitest/config';
import { dirname, resolve } from 'node:path';

/* stylesheets import as their text, as in the tsup build, so tests see the CSS each control ships */
const cssText = {
  name: 'css-text',
  enforce: 'pre' as const,
  resolveId(src: string, importer?: string) { return /\.css$/.test(src) && importer ? resolve(dirname(importer), src) + '?raw' : undefined; },
};
export default defineConfig({ plugins: [cssText], test: { css: true, environment: 'happy-dom', include: ['test/**/*.test.ts'], setupFiles: ['test/setup.ts'] } });
