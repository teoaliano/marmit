// Drives demo/index.html in headless Chrome: screenshots each state and fails on page errors.
import puppeteer from 'puppeteer-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const url = 'file://' + path.resolve(here, '../demo/index.html');
const out = n => path.join(here, 'shots', n + '.png');
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new', args: ['--hide-scrollbars'], defaultViewport: { width: 1000, height: 1400, deviceScaleFactor: 1 },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
await page.goto(url);
const wait = ms => new Promise(r => setTimeout(r, ms));
const shot = async (n, clip) => { await wait(900); await page.screenshot({ path: out(n), clip }); console.log('shot', n); };
const center = async sel => page.$eval(sel, el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });

await shot('01-initial');
// search melts open
const s = await center('#r6 .mm-search'); await page.mouse.click(...s); await page.keyboard.type('hello');
await shot('02-search-open', { x: 200, y: 0, width: 600, height: 1400 });
// dock panels
const dockBtn = async label => center(`.mm[aria-label="Canvas tools"] .mm-items > [aria-label="${label}"]`);
await page.mouse.click(...await dockBtn('Insert')); await shot('03-dock-insert');
await page.mouse.click(...await dockBtn('Fill')); await shot('04-dock-fill');
await page.mouse.click(...await dockBtn('Search')); await page.keyboard.type('foo'); await shot('05-dock-command');
await page.keyboard.press('Escape'); await wait(400);
await page.mouse.click(...await dockBtn('View')); await shot('06-dock-view-menu');
await page.keyboard.press('Escape');
// mid-flight: pull an inline bar
const r1 = await center('#r1 .mm [aria-label="Redo"]');
await page.mouse.move(r1[0] + 40, r1[1] - 2); await page.mouse.down(); await page.mouse.move(r1[0] + 60, r1[1] + 60, { steps: 8 });
await wait(250); await page.screenshot({ path: out('07-pull') , clip: { x: 150, y: 40, width: 700, height: 200 } }); console.log('shot 07-pull');
await page.mouse.up();
// contained: drag the left-docked bar and throw it at the bottom
await page.evaluate(() => document.getElementById('stage').scrollIntoView());
await wait(300);
const st = await page.$eval('#stage', el => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
const grab = await center('#stage .mm [aria-label="Redo"]');
await page.mouse.move(...grab); await page.mouse.down();
for (let i = 1; i <= 12; i++) { await page.mouse.move(grab[0] + i * 25, grab[1] + i * 18); await wait(16); }
await page.screenshot({ path: out('08-dragging'), clip: { x: st.x, y: st.y, width: st.w, height: st.h } }); console.log('shot 08-dragging');
await page.mouse.up();
await wait(120); await page.screenshot({ path: out('09-flight'), clip: { x: st.x, y: st.y, width: st.w, height: st.h } }); console.log('shot 09-flight');
await wait(1200); await page.screenshot({ path: out('10-landed'), clip: { x: st.x, y: st.y, width: st.w, height: st.h } }); console.log('shot 10-landed');
console.log('stage side:', await page.evaluate(() => islands.stage.side));
// collapse the dock
await page.evaluate(() => { window.scrollTo(0, 0); islands.dock.collapse(true); });
await shot('11-collapsed', { x: 0, y: 1100, width: 1000, height: 300 });
await page.evaluate(() => { islands.dock.collapse(false); islands.dock.setSide('right'); });
await wait(1400); await page.screenshot({ path: out('12-dock-right') }); console.log('shot 12-dock-right');
await page.evaluate(() => islands.dock.open('insert')); await shot('13-dock-right-insert');
// keyboard: open a panel with Enter, move with arrows, Esc returns focus to the trigger
await page.evaluate(() => islands.dock.setSide('bottom')); await wait(1200);
await page.evaluate(() => document.querySelector('.mm[aria-label="Canvas tools"] [data-mm-key="insert"]').focus());
await page.keyboard.press('Enter'); await wait(500);
const k1 = await page.evaluate(() => document.activeElement.textContent);
await page.keyboard.press('ArrowRight'); const k2 = await page.evaluate(() => document.activeElement.textContent);
await page.keyboard.press('Escape'); await wait(300);
const k3 = await page.evaluate(() => document.activeElement.getAttribute('aria-label'));
console.log('keyboard:', k1, '->', k2, '-> esc focus', k3);
if (k1 !== 'Text' || k2 !== 'Image' || k3 !== 'Insert') errors.push('keyboard navigation failed');
// tooltip on hover
const ub = await center('#r1 .mm [aria-label="Undo"]'); await page.mouse.move(...ub); await wait(700);
const tipTxt = await page.$eval('#r1 .mm-tip', el => el.classList.contains('on') ? el.textContent : '');
console.log('tooltip:', tipTxt); if (tipTxt !== 'Undo') errors.push('tooltip did not show');
await page.screenshot({ path: out('14-tooltip'), clip: { x: 250, y: 60, width: 500, height: 120 } });
// light theme
await page.mouse.move(5, 5); await wait(200);
await page.mouse.click(...await dockBtn('Light theme')); await wait(300);
await page.mouse.click(...await dockBtn('Fill'));
await shot('15-light', { x: 0, y: 0, width: 1000, height: 1400 });
// a panel opened right after createIsland grows out of its trigger (not from the stage's corner)
const grown = await page.evaluate(() => new Promise(res => {
  const host = document.createElement('div'); host.style.cssText = 'position:fixed;inset:0;pointer-events:none'; document.body.append(host);
  const isl = Marmit.createIsland({ container: host, mode: 'contained', label: 'Open at once', items: [{ type: 'button', label: 'A', icon: Marmit.icons.plus }, { type: 'menu', id: 'm', label: 'View', trigger: 'pill', items: [{ label: 'Zoom in' }] }] });
  isl.open('m');
  requestAnimationFrame(() => {
    const p = isl.el.querySelector('.mm-panel').getBoundingClientRect(), t = isl.el.querySelector('[data-mm-key="m"]').getBoundingClientRect();
    isl.destroy(); host.remove();
    res(Math.hypot(p.left + p.width / 2 - (t.left + t.width / 2), p.top + p.height / 2 - (t.top + t.height / 2)));
  });
}));
console.log('panel opened at mount starts', Math.round(grown), 'px from its trigger');
if (!(grown < 60)) errors.push('a panel opened at mount did not grow from its trigger');
// the canvas bar follows a theme change made by the page's own CSS while the island is at rest
const recolour = await page.evaluate(async () => {
  const cv = document.querySelector('.mm[aria-label="Canvas tools"] .mm-cv'); if (!cv) return 'dom renderer';
  const red = () => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] === 255 && d[i] === 255 && !d[i + 1] && !d[i + 2]) return true; return false; };
  const css = document.createElement('style'); css.textContent = 'html.lr-red .mm { --mm-bar: #f00 }'; document.head.append(css);
  await new Promise(r => setTimeout(r, 1500));
  document.documentElement.classList.add('lr-red'); await new Promise(r => setTimeout(r, 300));
  const on = red(); document.documentElement.classList.remove('lr-red'); css.remove(); await new Promise(r => setTimeout(r, 300));
  return on && !red() ? 'ok' : 'stale';
});
console.log('page CSS theme change at rest:', recolour);
if (recolour === 'stale') errors.push('the canvas bar ignored a theme change from page CSS');
console.log('values', JSON.stringify(await page.evaluate(() => ({ r2: islands.r2.values(), r3: islands.r3.values() }))));
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no page errors');
await browser.close();
process.exit(errors.length ? 1 : 0);
