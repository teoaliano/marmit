// Deterministic frames for pointer-driven motion (pull, throw, slider drag); same harness as frames.mjs.\n// Deterministic frames for visual diffing: a fake clock drives the animation loop, so frame N of an interaction is the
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
await adv(120);
const c = sel => p.$eval(sel, e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
const dock = s => `.mm[aria-label="Dock"] .mm-items > [aria-label="${s}"]`;
// each step: one pointer move, then one frame, so pointer timing and the fake clock stay in lockstep
const drag = async (from, path, shots, prefix) => {
  await p.mouse.move(...from); await adv(1); await p.mouse.down(); await adv(1);
  for (let i = 0; i < path.length; i++) { await p.mouse.move(...path[i]); await adv(1); if (shots.includes(i + 1)) await shot(`${prefix}-move${i + 1}`); }
  await p.mouse.up();
  for (const n of [1, 3, 6, 12, 24, 90]) { await adv(n - ([0, 1, 3, 6, 12, 24][[1, 3, 6, 12, 24, 90].indexOf(n)])); await shot(`${prefix}-release-f${n}`); }
};
// pull: grab Undo, pull up a little (the bar bends towards the pointer), let go (it springs back)
{ const [x, y] = await c(dock('Undo')); await drag([x, y], Array.from({ length: 10 }, (_, i) => [x + i * 2, y - i * 6]), [3, 6, 10], 'pull'); }
await p.mouse.move(5, 5); await adv(60);
// throw: grab Redo and fling it towards the right edge (re-docks there)
{ const [x, y] = await c(dock('Redo')); await drag([x, y], Array.from({ length: 8 }, (_, i) => [x + (i + 1) * 45, y - (i + 1) * 30]), [2, 5, 8], 'throw'); }
await p.mouse.move(5, 5); await adv(120); await shot('throw-rest');
await p.evaluate(() => islands.dock.setSide('bottom')); await adv(150);
// slider: drag the Size slider's value across
{ const [x, y] = await c(dock('Size')); await drag([x, y], Array.from({ length: 8 }, (_, i) => [x + (i + 1) * 9, y]), [4, 8], 'slider'); }
await p.mouse.move(5, 5); await adv(60);
await b.close();
console.log('frames written to', out);
