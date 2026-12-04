// How long a dragged item keeps its hover look after the drag ends (the pointer has left it): pull the dock's Undo
// button, release, and time until :hover clears. The SVG renderer's per-frame layouts made Chrome re-check after
// ~100ms; the canvas renderer has to ask for it (see hovFrames in island.ts). `node bench/hover.mjs <lib.js>...`
// (R=dom for the SVG renderer)
import puppeteer from 'puppeteer-core';
import path from 'node:path';
const libs = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--enable-gpu', '--use-angle=metal'] });
for (const lib of libs) {
  const res = [];
  for (let run = 0; run < 3; run++) {
    const p = await b.newPage(); await p.setViewport({ width: 900, height: 600, deviceScaleFactor: 2 });
    await p.goto('file://' + path.resolve('bench/host.html') + '?cards=12' + (process.env.R ? '&renderer=' + process.env.R : '')); await p.addScriptTag({ path: lib });
    await p.evaluate(() => window.__mount('both')); await new Promise(r => setTimeout(r, 1500));
    const [x, y] = await p.$eval('.mm[aria-label="Dock"] .mm-items > [aria-label="Undo"]', e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await p.mouse.move(x, y); await p.mouse.down();
    for (let i = 1; i <= 10; i++) { await p.mouse.move(x + i * 2, y - i * 6); await new Promise(r => setTimeout(r, 16)); }
    // poll in-page from the moment of release
    const watch = p.evaluate(() => new Promise(res => { const u = document.querySelector('.mm[aria-label="Dock"] .mm-items > [aria-label="Undo"]'); const t0 = performance.now();
      const f = () => { if (!u.matches(':hover')) return res(Math.round(performance.now() - t0)); if (performance.now() - t0 > 3000) return res('>3000'); requestAnimationFrame(f); }; window.addEventListener('pointerup', () => requestAnimationFrame(f), { once: true, capture: true }); }));
    await new Promise(r => setTimeout(r, 30));
    await p.mouse.up();
    res.push(await watch); await p.close();
  }
  console.log(path.basename(lib).padEnd(10), 'hover lingers after release (ms):', res.join(', '));
}
await b.close();
