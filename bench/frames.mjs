import { openHost } from './harness.mjs';
const [lib, out] = process.argv.slice(2);
const { b, p, adv, shot, c } = await openHost(lib, out);
await adv(1); await shot('mount-f1'); await adv(3); await shot('mount-f4');
await adv(116);
await shot('00-rest');
await p.evaluate(() => islands.dock.open('insert'));
for (const n of [2, 4, 7, 12, 60]) { await adv(n === 2 ? 2 : n - [2, 4, 7, 12, 60][[2, 4, 7, 12, 60].indexOf(n) - 1]); await shot('panel-open-f' + n); }
await p.evaluate(() => islands.dock.close());
for (const n of [3, 6, 60]) { await adv(n === 3 ? 3 : n - [3, 6, 60][[3, 6, 60].indexOf(n) - 1]); await shot('panel-close-f' + n); }
await p.evaluate(() => islands.dock.open('fill')); await adv(5); await shot('color-f5'); await adv(60); await shot('color-rest');
await p.evaluate(() => islands.dock.close()); await adv(60);
await p.evaluate(() => islands.inl.open('s'));
for (const n of [3, 6, 10, 60]) { await adv(n === 3 ? 3 : n - [3, 6, 10, 60][[3, 6, 10, 60].indexOf(n) - 1]); await shot('search-f' + n); }
await p.evaluate(() => islands.inl.close()); await adv(4); await shot('search-close-f4'); await adv(60);
const u = await c('.mm[aria-label="Dock"] .mm-items > [aria-label="Undo"]');
await p.mouse.move(...u); await p.mouse.down(); await adv(3); await shot('dent-f3'); await adv(30); await shot('dent-held');
await p.mouse.up(); await adv(4); await shot('dent-release-f4'); await adv(60);
await p.mouse.move(5, 5); await adv(30);
await p.evaluate(() => islands.dock.collapse(true)); await adv(6); await shot('collapse-f6'); await adv(60); await shot('collapsed');
await p.evaluate(() => islands.dock.collapse(false)); await adv(60);
await p.evaluate(() => islands.dock.setSide('right')); for (const n of [5, 12, 25]) { await adv(n === 5 ? 5 : n - [5, 12, 25][[5, 12, 25].indexOf(n) - 1]); await shot('redock-f' + n); }
await adv(90); await shot('right-rest');
await p.evaluate(() => islands.dock.open('insert')); await adv(6); await shot('right-panel-f6'); await adv(60); await shot('right-panel-rest');
await p.evaluate(() => { islands.dock.close(); islands.dock.setSide('bottom'); islands.dock.update({ theme: 'light' }); }); await adv(120); await shot('light-rest');
await p.evaluate(() => islands.dock.open('insert')); await adv(5); await shot('light-panel-f5');
await b.close();
console.log('frames written to', out);
