// Pixel diff of two frame folders made by bench/frames.mjs: share of pixels that differ by more than a small tolerance.
import puppeteer from 'puppeteer-core';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
const [a, bdir, outDir] = process.argv.slice(2);
const br = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const p = await br.newPage();
let worst = 0;
for (const f of readdirSync(a).filter(f => f.endsWith('.png')).sort()) {
  const A = 'data:image/png;base64,' + readFileSync(path.join(a, f)).toString('base64'), B = 'data:image/png;base64,' + readFileSync(path.join(bdir, f)).toString('base64');
  const r = await p.evaluate(async (A, B) => {
    const load = s => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.src = s; });
    const [ia, ib] = await Promise.all([load(A), load(B)]);
    const w = ia.width, h = ia.height, c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(ia, 0, 0); const da = g.getImageData(0, 0, w, h).data; g.clearRect(0, 0, w, h); g.drawImage(ib, 0, 0); const db = g.getImageData(0, 0, w, h).data;
    let n = 0, n2 = 0, max = 0;
    const o = new OffscreenCanvas(w, h), og = o.getContext('2d'), od = og.createImageData(w, h);
    for (let i = 0; i < da.length; i += 4) { const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2])); if (d > max) max = d; if (d > 24) n++; if (d > 64) n2++; od.data[i] = d > 24 ? 255 : da[i] * .3; od.data[i + 1] = da[i + 1] * .3; od.data[i + 2] = da[i + 2] * .3; od.data[i + 3] = 255; }
    og.putImageData(od, 0, 0); const blob = await o.convertToBlob(); const buf = await blob.arrayBuffer();
    return { pct: n / (w * h) * 100, pct64: n2 / (w * h) * 100, max, png: btoa(String.fromCharCode(...new Uint8Array(buf).slice(0, 0))) };
  }, A, B);
  worst = Math.max(worst, r.pct);
  console.log(f.padEnd(26), 'differing px >24:', r.pct.toFixed(3) + '%', ' >64:', r.pct64.toFixed(3) + '%', ' max delta', r.max);
}
console.log('worst', worst.toFixed(3) + '%');
await br.close();
