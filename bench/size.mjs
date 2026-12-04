/* What an app ships, per usage: each scenario is bundled from the built package (dist/vanilla, ESM) the way an app's
   bundler would, minified, and measured gzipped and brotli'd. With --check, fails when a scenario passes its budget.
   npm run size */
import { build } from 'esbuild';
import { gzipSync, brotliCompressSync, constants } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = path.join(root, 'dist/vanilla/index.js');
const SCENARIOS = [
  { name: 'core: createIsland with the basics (buttons, separator, search)', budget: 25,
    code: `import { createIsland, icons } from 'marmit'; createIsland({ items: [{ type: 'button', label: 'Undo', icon: icons.undo }, { type: 'search', id: 'q' }] });` },
  { name: 'typical dock: + grid, menu, slider, segmented, switch', budget: 33,
    code: `import { createIsland, use, grid, menu, slider, segmented, toggleSwitch, icons } from 'marmit'; use(grid, menu, slider, segmented, toggleSwitch);
           createIsland({ items: [{ type: 'grid', label: 'Insert', icon: icons.plus, items: [{ label: 'Text', icon: icons.text }] }, { type: 'button', label: 'Undo', icon: icons.undo }, { type: 'menu', label: 'More', icon: icons.more, items: [] }] });` },
  { name: 'everything: every control, detach and icon', budget: 66,
    code: `import { createIsland, use, icons, useIcons, detach, pill, segmented, toggleSwitch, slider, stepper, swatches, thumbs, field, status, avatars, progress, menu, select, grid, command, panel, color, fields, anchor, pad, transition, gradient, knobs } from 'marmit';
           use(pill, segmented, toggleSwitch, slider, stepper, swatches, thumbs, field, status, avatars, progress, menu, select, grid, command, panel, color, fields, anchor, pad, transition, gradient, knobs, detach); useIcons({ ...icons }); createIsland({ items: [] });` },
];
const kb = n => (n / 1024).toFixed(1);
let over = 0;
for (const s of SCENARIOS) {
  const r = await build({ stdin: { contents: s.code, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, alias: { marmit: pkg }, target: 'es2020' });
  const t = r.outputFiles[0].contents, gz = gzipSync(t, { level: 9 }).length, br = brotliCompressSync(t, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
  const bad = gz / 1024 > s.budget; over += bad;
  console.log(`${bad ? '✗' : '✓'} ${s.name.padEnd(66)} min ${kb(t.length).padStart(6)}  gz ${kb(gz).padStart(5)}  br ${kb(br).padStart(5)}   budget ${s.budget} kB gz`);
}
const iife = readFileSync(path.join(root, 'dist/vanilla/browser.global.js'));
console.log(`  <script> build (everything)${' '.repeat(39)} min ${kb(iife.length).padStart(6)}  gz ${kb(gzipSync(iife, { level: 9 }).length).padStart(5)}`);
if (process.argv.includes('--check') && over) { console.error(`${over} scenario(s) over budget`); process.exit(1); }
