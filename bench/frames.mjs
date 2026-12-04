// Deterministic frames for visual diffing: a fake clock drives the animation loop, so frame N of an interaction is the
// same picture on every run. `node bench/frames.mjs <lib.js> <outDir>`; compare two outDirs with bench/diff.mjs.
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const [lib, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--enable-gpu', '--use-angle=metal', '--font-render-hinting=none'] });
const p = await b.newPage(); await p.setViewport({ width: 900, height: 600, deviceScaleFactor: 2 });
await p.evaluateOnNewDocument(() => {
  let now = 0, q = [];
  performance.now = () => now;
  window.requestAnimationFrame = cb => { q.push(cb); return q.length; };
  window.cancelAnimationFrame = () => {};
  window.__adv = (frames, ms = 1000 / 60) => { for (let i = 0; i < frames; i++) { now += ms; const r = q; q = []; r.forEach(cb => cb(now)); } };
  window.requestIdleCallback = undefined;   // keep idle work out of the picture timing
});
await p.goto('file://' + path.join(here, 'host.html') + '?cards=12' + (process.env.RENDERER ? '&renderer=' + process.env.RENDERER : ''));
await p.addScriptTag({ path: path.resolve(lib) });
await p.addStyleTag({ content: '*{transition:none!important;animation:none!important;caret-color:transparent!important}' });
await p.evaluate(() => { window.__mount('both'); });
const adv = n => p.evaluate(n => __adv(n), n);
const shot = async name => { await new Promise(r => setTimeout(r, 60)); await p.screenshot({ path: path.join(out, name + '.png') }); };
await adv(1); await shot('mount-f1'); await adv(3); await shot('mount-f4');
await adv(116);
const c = sel => p.$eval(sel, e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
await shot('00-rest');
// panel open, mid-flight and settled
await p.evaluate(() => islands.dock.open('insert'));
for (const n of [2, 4, 7, 12, 60]) { await adv(n === 2 ? 2 : n - [2, 4, 7, 12, 60][[2, 4, 7, 12, 60].indexOf(n) - 1]); await shot('panel-open-f' + n); }
await p.evaluate(() => islands.dock.close());
for (const n of [3, 6, 60]) { await adv(n === 3 ? 3 : n - [3, 6, 60][[3, 6, 60].indexOf(n) - 1]); await shot('panel-close-f' + n); }
// colour panel
await p.evaluate(() => islands.dock.open('fill')); await adv(5); await shot('color-f5'); await adv(60); await shot('color-rest');
await p.evaluate(() => islands.dock.close()); await adv(60);
// search melt on the inline bar
await p.evaluate(() => islands.inl.open('s'));
for (const n of [3, 6, 10, 60]) { await adv(n === 3 ? 3 : n - [3, 6, 10, 60][[3, 6, 10, 60].indexOf(n) - 1]); await shot('search-f' + n); }
await p.evaluate(() => islands.inl.close()); await adv(4); await shot('search-close-f4'); await adv(60);
// press dent
const u = await c('.mm[aria-label="Dock"] .mm-items > [aria-label="Undo"]');
await p.mouse.move(...u); await p.mouse.down(); await adv(3); await shot('dent-f3'); await adv(30); await shot('dent-held');
await p.mouse.up(); await adv(4); await shot('dent-release-f4'); await adv(60);
await p.mouse.move(5, 5); await adv(30);
// collapse
await p.evaluate(() => islands.dock.collapse(true)); await adv(6); await shot('collapse-f6'); await adv(60); await shot('collapsed');
await p.evaluate(() => islands.dock.collapse(false)); await adv(60);
// re-dock to the right
await p.evaluate(() => islands.dock.setSide('right')); for (const n of [5, 12, 25]) { await adv(n === 5 ? 5 : n - [5, 12, 25][[5, 12, 25].indexOf(n) - 1]); await shot('redock-f' + n); }
await adv(90); await shot('right-rest');
await p.evaluate(() => islands.dock.open('insert')); await adv(6); await shot('right-panel-f6'); await adv(60); await shot('right-panel-rest');
// light theme
await p.evaluate(() => { islands.dock.close(); islands.dock.setSide('bottom'); islands.dock.update({ theme: 'light' }); }); await adv(120); await shot('light-rest');
await p.evaluate(() => islands.dock.open('insert')); await adv(5); await shot('light-panel-f5');
await b.close();
console.log('frames written to', out);
