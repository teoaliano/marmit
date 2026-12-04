// Measures what Marmit costs a host page: bundle weight, load, mount, idle, and every animated interaction, on a
// fast desktop and on an emulated low-end phone. Run `npm run build` first, then `node bench/perf.mjs [--json out.json]`.
import puppeteer from 'puppeteer-core';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync, brotliCompressSync } from 'node:zlib';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const lib = process.env.LIB ? path.resolve(process.env.LIB) : path.resolve(here, '../dist/vanilla/browser.global.js');
const css = path.resolve(here, '../dist/styles.css');
const url = 'file://' + path.resolve(here, 'host.html');
const jsonOut = process.argv.includes('--json') ? process.argv[process.argv.indexOf('--json') + 1] : null;
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',') : null;
const wait = ms => new Promise(r => setTimeout(r, ms));
const r1 = v => Math.round(v * 10) / 10;

/* ---------------- bundle ---------------- */
const size = f => { const b = readFileSync(f); return { raw: b.length, gzip: gzipSync(b, { level: 9 }).length, brotli: brotliCompressSync(b).length }; };
const bundle = { js: size(lib), css: size(css) };

/* ---------------- devices ---------------- */
const PROFILES = {
  desktop: { viewport: { width: 1280, height: 800, deviceScaleFactor: 2 }, cpu: 1 },
  'low-end phone': { viewport: { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: false }, cpu: 6 },
};

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new', args: ['--hide-scrollbars', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-precise-memory-info'],
});

/* ---------------- trace: main-thread self time by kind, plus raster and GPU ---------------- */
const KIND = n =>
  /^(FunctionCall|EvaluateScript|FireAnimationFrame|EventDispatch|TimerFire|RunMicrotasks|v8\.|V8\.|MinorGC|MajorGC|GCEvent|BlinkGC)/.test(n) ? 'script'
  : /^(UpdateLayoutTree|RecalculateStyles|ScheduleStyleRecalculation|ParseAuthorStyleSheet)/.test(n) ? 'style'
  : /^(Layout|UpdateLayout|InvalidateLayout)$/.test(n) ? 'layout'
  : /^(Paint|PrePaint|PaintImage|Layerize|UpdateLayer|UpdateLayerTree|PaintSetup)$/.test(n) ? 'paint'
  : /^(CompositeLayers|Commit|ProxyMain::BeginMainFrame::commit)$/.test(n) ? 'composite' : null;
function digest(trace) {
  const ev = trace.traceEvents;
  const names = {}; for (const e of ev) if (e.name === 'thread_name') names[e.pid + ':' + e.tid] = e.args.name;
  const pnames = {}; for (const e of ev) if (e.name === 'process_name') pnames[e.pid] = e.args.name;
  // the page's main thread: the renderer main with the most events
  const counts = {}; for (const e of ev) if (names[e.pid + ':' + e.tid] === 'CrRendererMain' && e.ph === 'X') counts[e.pid + ':' + e.tid] = (counts[e.pid + ':' + e.tid] || 0) + 1;
  const main = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
  const out = { script: 0, style: 0, layout: 0, paint: 0, composite: 0, raster: 0, gpu: 0 };
  const mainEv = ev.filter(e => e.ph === 'X' && e.dur && e.pid + ':' + e.tid === main && KIND(e.name)).sort((a, b) => a.ts - b.ts || b.dur - a.dur);
  // self time: subtract children of the same thread
  const stack = [];
  for (const e of mainEv) {
    while (stack.length && stack.at(-1).ts + stack.at(-1).dur <= e.ts) stack.pop();
    const parent = stack.at(-1); if (parent) parent.self -= e.dur;
    e.self = e.dur; stack.push(e);
  }
  const by = {};
  for (const e of mainEv) { out[KIND(e.name)] += Math.max(0, e.self) / 1000; by[e.name] = (by[e.name] || 0) + Math.max(0, e.self) / 1000; }
  out.top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => k + ' ' + r1(v)).join(', ');
  for (const e of ev) {
    if (e.ph !== 'X' || !e.dur) continue;
    const t = names[e.pid + ':' + e.tid] || '';
    if (/CompositorTileWorker|RasterWorker/.test(t) && /^(RasterTask|TaskGraphRunner::RunTask)$/.test(e.name)) out.raster += e.dur / 1000;
    if (/GPU/i.test(pnames[e.pid] || '') && /CrGpuMain|VizCompositorThread/.test(t) && /^(GpuChannel::ExecuteDeferredRequest|CommandBufferStub::OnAsyncFlush|SkiaOutputSurfaceImplOnGpu::SwapBuffers|DisplayScheduler::DrawAndSwap)$/.test(e.name)) out.gpu += e.dur / 1000;
  }
  for (const k in out) if (typeof out[k] === 'number') out[k] = r1(out[k]);
  return out;
}

async function run(profileName) {
  const prof = PROFILES[profileName];
  const results = { profile: profileName };
  const page = await browser.newPage();
  await page.setViewport(prof.viewport);
  const cdp = await page.createCDPSession();
  await cdp.send('Performance.enable');
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  const gc = () => cdp.send('HeapProfiler.collectGarbage').catch(() => {});

  // tag the library's animation frames so its own loop can be timed apart from the probe
  await page.evaluateOnNewDocument(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.__lib = { frames: 0, ms: 0, max: 0 };
    window.requestAnimationFrame = cb => raf(t => {
      if (cb.__probe) return cb(t);
      const s = performance.now(); cb(t); const d = performance.now() - s;
      if (window.__probe) { window.__lib.frames++; window.__lib.ms += d; window.__lib.max = Math.max(window.__lib.max, d); }
    });
    window.__events = [];
    try { new PerformanceObserver(l => l.getEntries().forEach(e => window.__events.push({ name: e.name, d: e.duration, p: e.processingEnd - e.processingStart }))).observe({ type: 'event', durationThreshold: 16, buffered: true }); } catch {}
  });
  await page.goto(url);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: prof.cpu });

  if (profileName === 'desktop') results.gpu = await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl'); const x = g?.getExtension('WEBGL_debug_renderer_info'); return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'none'; });

  const refresh = await page.evaluate(() => new Promise(res => { const t = []; const g = x => { t.push(x); if (t.length < 61) requestAnimationFrame(g); else { const d = t.slice(1).map((v, i) => v - t[i]).sort((a, b) => a - b); res(d[30]); } }; g.__probe = true; requestAnimationFrame(g); }));
  results.refreshMs = r1(refresh);
  results.scenarios = {};
  const measure = async (name, fn) => {
    await gc(); await wait(300);
    await page.evaluate(() => { window.__frames = []; window.__long = []; window.__events = []; window.__lib = { frames: 0, ms: 0, max: 0 }; window.__probe = true; });
    const m0 = await metrics();
    await page.tracing.start({ categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'blink', 'cc', 'gpu', 'viz', 'v8'] });
    const t0 = Date.now();
    await fn();
    const wall = Date.now() - t0;
    const trace = JSON.parse(Buffer.from(await page.tracing.stop()).toString("utf8"));
    const m1 = await metrics();
    const pg = await page.evaluate(() => { window.__probe = false; return { frames: window.__frames, long: window.__long, lib: window.__lib, events: window.__events }; });
    const budget = refresh;
    const d = pg.frames.slice(1).map((t, i) => t - pg.frames[i]).sort((a, b) => a - b);
    const q = p => d.length ? r1(d[Math.min(d.length - 1, Math.floor(p * d.length))]) : 0;
    const dropped = d.reduce((n, x) => n + Math.max(0, Math.round(x / budget) - 1), 0);
    const tr = digest(trace);
    results.scenarios[name] = {
      wallMs: wall,
      fps: r1(d.length / (d.reduce((a, b) => a + b, 0) / 1000 || 1)), missedPct: r1(dropped / (d.length + dropped) * 100),
      frameP50: q(.5), frameP95: q(.95), frameMax: q(.999), dropped,
      longTasks: pg.long.length, longestTask: r1(Math.max(0, ...pg.long)),
      inp: r1(Math.max(0, ...pg.events.filter(e => e.d < 2000).map(e => e.d))), inputJs: r1(Math.max(0, ...pg.events.map(e => e.p))),
      libFrames: pg.lib.frames, libJsPerFrame: pg.lib.frames ? r1(pg.lib.ms / pg.lib.frames) : 0, libJsMaxFrame: r1(pg.lib.max),
      mainScriptMs: r1((m1.ScriptDuration - m0.ScriptDuration) * 1000),
      mainStyleMs: r1((m1.RecalcStyleDuration - m0.RecalcStyleDuration) * 1000), styleRecalcs: m1.RecalcStyleCount - m0.RecalcStyleCount,
      mainLayoutMs: r1((m1.LayoutDuration - m0.LayoutDuration) * 1000), layouts: m1.LayoutCount - m0.LayoutCount,
      mainBusyPct: r1((m1.TaskDuration - m0.TaskDuration) * 1000 / wall * 100),
      trace: tr,
    };
    console.log(`  [${profileName}] ${name}: fps ${results.scenarios[name].fps}, p95 ${results.scenarios[name].frameP95}ms, dropped ${dropped}, lib JS ${results.scenarios[name].libJsPerFrame}ms/frame over ${pg.lib.frames} frames, busy ${results.scenarios[name].mainBusyPct}%`);
  };
  // baseline: the same page with no toolbar mounted (library not even loaded)
  await measure('BASELINE idle (5 s)', () => wait(5000));
  await measure('BASELINE mouse moving over the app', async () => { for (let i = 0; i < 180; i++) { await page.mouse.move(100 + (i * 7) % 900, 200 + (i * 13) % 300); await wait(16); } });
  /* ---- load + mount ---- */
  await gc(); let m0 = await metrics();
  await page.addScriptTag({ path: lib });
  let m1 = await metrics();
  results.load = { scriptMs: r1((m1.ScriptDuration - m0.ScriptDuration) * 1000), heapKB: r1((m1.JSHeapUsedSize - m0.JSHeapUsedSize) / 1024) };
  await gc(); m0 = await metrics();
  await page.evaluate(() => window.__mount('both'));
  await wait(1500); await gc(); m1 = await metrics();
  results.mount = {
    createIslandMs: r1(await page.evaluate(() => window.__mountMs)),
    scriptMs: r1((m1.ScriptDuration - m0.ScriptDuration) * 1000),
    styleMs: r1((m1.RecalcStyleDuration - m0.RecalcStyleDuration) * 1000),
    layoutMs: r1((m1.LayoutDuration - m0.LayoutDuration) * 1000),
    domNodes: m1.Nodes - m0.Nodes,
    listeners: m1.JSEventListeners - m0.JSEventListeners,
    heapKB: r1((m1.JSHeapUsedSize - m0.JSHeapUsedSize) / 1024),
    styleSheets: await page.evaluate(() => document.querySelectorAll('style').length),
    cssRules: await page.evaluate(() => [...document.styleSheets].reduce((n, s) => { try { return n + s.cssRules.length; } catch { return n; } }, 0)),
  };

  const center = sel => page.$eval(sel, el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  const dock = s => `.mm[aria-label="Dock"] .mm-items > [aria-label="${s}"]`;

  const scenarios = {
    'idle (5 s)': async () => { await wait(5000); },
    'mouse moving over the app': async () => {
      for (let i = 0; i < 180; i++) { await page.mouse.move(100 + (i * 7) % 900, 200 + (i * 13) % 300); await wait(16); }
    },
    'open + close panel': async () => {
      for (let k = 0; k < 2; k++) {
        await page.mouse.click(...await center(dock('Insert'))); await wait(1100);
        await page.keyboard.press('Escape'); await wait(1100);
      }
    },
    'open color panel (heavy content)': async () => {
      await page.mouse.click(...await center(dock('Fill'))); await wait(1200);
      await page.keyboard.press('Escape'); await wait(1100);
    },
    'search melt open + close': async () => {
      await page.mouse.click(...await center('#inl .mm-search')); await wait(1100);
      await page.keyboard.press('Escape'); await wait(1100);
    },
    'press dent (hold a button)': async () => {
      const p = await center(dock('Undo'));
      for (let k = 0; k < 3; k++) { await page.mouse.move(...p); await page.mouse.down(); await wait(500); await page.mouse.up(); await wait(500); }
    },
    'slider drag': async () => {
      const p = await center('.mm[aria-label="Dock"] .mm-sf');
      await page.mouse.move(...p); await page.mouse.down();
      for (let i = 0; i < 90; i++) { await page.mouse.move(p[0] + Math.sin(i / 10) * 70, p[1]); await wait(16); }
      await page.mouse.up(); await wait(800);
    },
    'drag + throw to re-dock': async () => {
      const p = await center(dock('Redo'));
      for (const [dx, dy] of [[1, -1], [-1, 1]]) {
        const q = dx > 0 ? p : await center(dock('Redo'));
        await page.mouse.move(...q); await page.mouse.down();
        for (let i = 1; i <= 14; i++) { await page.mouse.move(q[0] + dx * i * 30, q[1] + dy * i * 22); await wait(16); }
        await page.mouse.up(); await wait(1600);
      }
    },
    'collapse + expand': async () => {
      await page.evaluate(() => islands.dock.collapse(true)); await wait(1200);
      await page.evaluate(() => islands.dock.collapse(false)); await wait(1200);
    },
  };

  for (const [name, fn] of Object.entries(scenarios)) if (!only || only.some(o => name.includes(o))) await measure(name, fn);

  /* ---- A/B: what the goo filter and the shadows cost, on the panel scenario ---- */
  const ab = async (label, setup, undo) => { await page.evaluate(setup); await measure('panel, ' + label, scenarios['open + close panel']); await page.evaluate(undo); };
  await ab('goo blur off', () => islands.dock.update({ physics: { blur: 0 } }), () => islands.dock.update({ physics: { blur: 7 } }));
  await ab('shadows off', () => { const s = document.createElement('style'); s.id = 'noshadow'; s.textContent = '.mm-goo,.mm-crisp,.mm-crisp.solo{filter:none!important}'; document.head.append(s); }, () => document.getElementById('noshadow').remove());
  await ab('goo + shadows off', () => { islands.dock.update({ physics: { blur: 0 } }); const s = document.createElement('style'); s.id = 'noshadow'; s.textContent = '.mm-goo,.mm-crisp,.mm-crisp.solo{filter:none!important}'; document.head.append(s); }, () => { islands.dock.update({ physics: { blur: 7 } }); document.getElementById('noshadow').remove(); });

  /* ---- interference: the host's own JS animation, alone, then while the toolbar animates ---- */
  const host = async (label, during) => {
    await page.evaluate(() => { window.__stopHost = window.__hostAnim(300); });
    await wait(400);
    await page.evaluate(() => { window.__frames = []; window.__probe = true; });
    await during();
    const f = await page.evaluate(() => { window.__probe = false; window.__stopHost(); return window.__frames; });
    const d = f.slice(1).map((t, i) => t - f[i]);
    return { label, fps: r1(d.length / (d.reduce((a, b) => a + b, 0) / 1000 || 1)), dropped: d.reduce((n, x) => n + Math.max(0, Math.round(x / refresh) - 1), 0), missedPct: r1(d.reduce((n, x) => n + Math.max(0, Math.round(x / refresh) - 1), 0) / (d.reduce((a, b) => a + b, 0) / refresh) * 100) };
  };
  results.interference = [
    await host('host animation, toolbar idle', () => wait(2200)),
    await host('host animation + panel open/close', async () => { await page.mouse.click(...await center(dock('Insert'))); await wait(1100); await page.keyboard.press('Escape'); await wait(1100); }),
  ];

  /* ---- many islands (a panel of slider rows is N islands): mount cost and per-mousemove cost scale with N ---- */
  results.scale = [];
  for (const n of [1, 10, 30]) {
    await gc();
    const r = await page.evaluate(async n => {
      const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:120px;'; document.body.append(box);
      const t0 = performance.now(), made = [];
      for (let i = 0; i < n; i++) { const c = document.createElement('div'); box.append(c); made.push(Marmit.createIsland({ mode: 'inline', container: c, items: [{ type: 'slider', id: 'v', label: 'v', value: 50 }] })); }
      const mount = performance.now() - t0;
      await new Promise(r => setTimeout(r, 800));
      // dispatch synthetic pointermoves anywhere on the page: every island listens on window
            made.forEach(m => m.destroy()); box.remove();
      return { n, mountMs: Math.round(mount * 10) / 10, perIslandMs: Math.round(mount / n * 100) / 100 };
    }, n);
    results.scale.push(r);
  }

  /* ---- pointermove anywhere on the page: a collapsible docked island hit-tests every move ---- */
  results.pointermove = await page.evaluate(() => {
    const app = document.getElementById('app'), cards = app.children;
    const run = (dirty, on) => {
      const ev = () => new PointerEvent('pointermove', { clientX: 600, clientY: 400, bubbles: true });
      const t = performance.now();
      for (let i = 0; i < 300; i++) { if (dirty) cards[i % 200].style.paddingTop = (i % 2) + 'px'; app.dispatchEvent(ev()); }
      if (dirty) void app.offsetHeight;
      return (performance.now() - t) / 300;
    };
    const withIsl = { clean: run(false), dirty: run(true) };
    islands.dock.update({ collapsible: false });
    const without = { clean: run(false), dirty: run(true) };
    islands.dock.update({ collapsible: true });
    const us = v => Math.round(v * 1000);
    return { cleanLayoutUs: us(withIsl.clean - without.clean), dirtyLayoutUs: us(withIsl.dirty - without.dirty), dirtyBaselineUs: us(without.dirty) };
  });

  /* ---- leaks: mount and destroy 40 times ---- */
  await page.evaluate(() => Object.values(islands).forEach(i => i.destroy()));
  await gc(); m0 = await metrics();
  await page.evaluate(() => { for (let i = 0; i < 40; i++) { window.__mount('both'); Object.values(islands).forEach(x => x.destroy()); } });
  await wait(500); await gc(); await gc(); m1 = await metrics();
  results.leak = { cycles: 40, domNodesLeft: m1.Nodes - m0.Nodes, listenersLeft: m1.JSEventListeners - m0.JSEventListeners, heapKB: r1((m1.JSHeapUsedSize - m0.JSHeapUsedSize) / 1024) };

  await page.close();
  return results;
}

/* ---- host page size: every animated frame repaints the whole document, so cost grows with the host's DOM ---- */
async function hostSize() {
  const out = [];
  for (const [pname, cpu] of [['desktop', 1], ['low-end phone', 6]]) for (const cards of [200, 2000]) {
    const page = await browser.newPage(); await page.setViewport(PROFILES[pname].viewport);
    await page.goto(url + '?cards=' + cards); await page.addScriptTag({ path: lib });
    await page.evaluate(() => window.__mount('dock')); await wait(1200);
    const cdp = await page.createCDPSession(); await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    const c = await page.$eval('.mm[aria-label="Dock"] .mm-items > [aria-label="Insert"]', e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await page.tracing.start({ categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline'] });
    await page.mouse.click(...c); await wait(1000); await page.keyboard.press('Escape'); await wait(1000);
    const t = JSON.parse(Buffer.from(await page.tracing.stop()).toString('utf8'));
    const X = t.traceEvents.filter(e => e.ph === 'X' && e.name === 'Paint' && e.args?.data?.nodeName === '#document');
    out.push({ profile: pname, cards, documentPaints: X.length, paintMsPerFrame: r1(X.reduce((s, e) => s + e.dur, 0) / 1000 / (X.length || 1)) });
    await page.close();
  }
  return out;
}

const all = { bundle, runs: [] };
for (const p of Object.keys(PROFILES)) { console.log('profile', p); all.runs.push(await run(p)); }
all.hostSize = await hostSize();
console.log('host size', JSON.stringify(all.hostSize));
await browser.close();
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(all, null, 2));
console.log(JSON.stringify(all, null, 2));
