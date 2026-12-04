// The frame harness behind frames.mjs and frames-pointer.mjs: Chrome on host.html with a fake clock, so frame N of an
// interaction is the same picture on every run. openHost() returns the browser, the page and the helpers a scene uses.
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));

export async function openHost(lib, out) {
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
  const c = sel => p.$eval(sel, e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  return { b, p, adv, shot, c };
}
