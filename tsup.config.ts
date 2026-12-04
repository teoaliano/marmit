import { defineConfig, type Options } from 'tsup';
import { transform } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

/* the stylesheet ships inside the JS as a string: minify it on the way in (comments and spacing were a third of the bundle) */
const cssText = {
  name: 'css-minified-text',
  setup(build: any) {
    // a path not ending in .css, so tsup's own CSS loader (which matches *.css in any namespace) leaves it to us
    build.onResolve({ filter: /\.css$/ }, (a: { path: string; resolveDir: string }) => ({ path: resolve(a.resolveDir, a.path) + '#min', namespace: 'css-text' }));
    build.onLoad({ filter: /#min$/, namespace: 'css-text' }, async (a: { path: string }) =>
      ({ contents: (await transform(await readFile(a.path.slice(0, -4), 'utf8'), { loader: 'css', minify: true })).code, loader: 'text' }));
  },
};
const base: Options = { splitting: false, sourcemap: true, dts: true, target: 'es2020', loader: { '.css': 'text' }, esbuildPlugins: [cssText] };

export default defineConfig([
  // React is the root entry, like DialKit
  { ...base, entry: { index: 'src/react/index.ts' }, format: ['esm', 'cjs'], external: ['react', 'react-dom'], banner: { js: '"use client";' } },
  { ...base, entry: { index: 'src/vanilla/index.ts' }, outDir: 'dist/vanilla', format: ['esm', 'cjs'] },
  { ...base, entry: { browser: 'src/vanilla/browser.ts' }, outDir: 'dist/vanilla', format: ['iife'], globalName: 'Marmit', dts: false, minify: true },
  { ...base, entry: { index: 'src/vue/index.ts' }, outDir: 'dist/vue', format: ['esm'], external: ['vue'] },
  { ...base, entry: { index: 'src/svelte/index.ts' }, outDir: 'dist/svelte', format: ['esm'], external: ['svelte'] },
  { ...base, entry: { index: 'src/solid/index.ts' }, outDir: 'dist/solid', format: ['esm'], external: ['solid-js', 'solid-js/web'] },
  { ...base, entry: { index: 'src/element/index.ts', register: 'src/element/register.ts' }, outDir: 'dist/element', format: ['esm'] },
]);
