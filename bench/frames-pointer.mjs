// Deterministic frames for pointer-driven motion (pull, throw, slider drag): the fake clock of frames.mjs, with the
// pointer moved one step per frame. `node bench/frames-pointer.mjs <lib.js> <outDir>`; compare two outDirs with bench/diff.mjs.
import { openHost } from './harness.mjs';
const [lib, out] = process.argv.slice(2);
const { b, p, adv, shot, c } = await openHost(lib, out);
await adv(120);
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
