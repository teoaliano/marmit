/* anchor control: a 3 × 3 dot grid on the bar that sets horizontal and vertical alignment in one click. The chosen
   dot is a filled highlight that springs between cells, stretching as it goes, and can be dragged. */
import type { AnchorValue, AnchorX, AnchorY } from '../types';
import { h, head, trigger, type Build } from './dom';
import { grab, rubber, squish, type Box } from './squish';

export const ANCHOR_X: AnchorX[] = ['left', 'center', 'right'];
export const ANCHOR_Y: AnchorY[] = ['top', 'center', 'bottom'];

/** a clean value: anything invalid falls back to `def`, then to center */
export function anchorNorm(v: unknown, def?: unknown): AnchorValue {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<AnchorValue>, d = (def && typeof def === 'object' ? def : {}) as Partial<AnchorValue>;
  const pick = <T>(all: T[], a: unknown, b: unknown) => (all.includes(a as T) ? a : all.includes(b as T) ? b : 'center') as T;
  return { x: pick(ANCHOR_X, o.x, d.x), y: pick(ANCHOR_Y, o.y, d.y) };
}

/** the cell an arrow key moves to, one step and no wrapping; null if the key isn't an arrow */
export function anchorMove(v: AnchorValue, key: string): AnchorValue | null {
  const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[key];
  if (!d) return null;
  const i = Math.max(0, Math.min(2, ANCHOR_X.indexOf(v.x) + d[0])), j = Math.max(0, Math.min(2, ANCHOR_Y.indexOf(v.y) + d[1]));
  return { x: ANCHOR_X[i], y: ANCHOR_Y[j] };
}

export const anchorLabel = (x: AnchorX, y: AnchorY) =>
  x === 'center' && y === 'center' ? 'Center' : `${y[0].toUpperCase() + y.slice(1)} ${x}`;

/** sizes of the two grids: on the bar it fits a round 32px item (the corner cells sit inside the circle); in a panel
    it's big enough to aim at comfortably */
const SIZES = { bar: { cell: 7.5, pad: 4.75, hl: 6.5 }, panel: { cell: 44, pad: 6, hl: 18 } };

/** the 3 × 3 grid itself: cells, keys and the sprung highlight. `pick` is called with the new value. */
function grid(kind: 'bar' | 'panel', label: () => string, value: () => AnchorValue, pick: (v: AnchorValue) => void) {
  const S = SIZES[kind];
  const el = h('div', 'mm-anchor' + (kind === 'panel' ? ' big' : ''), { role: 'radiogroup' }), hl = h('i', 'mm-anchor-hl', { 'aria-hidden': 'true' });
  hl.style.width = hl.style.height = S.hl + 'px';
  hl.style.left = hl.style.top = S.pad + (S.cell - S.hl) / 2 + 'px';
  const cells: HTMLButtonElement[] = [];
  ANCHOR_Y.forEach(y => ANCHOR_X.forEach(x => {
    const b = h('button', 'mm-anchor-cell', { type: 'button', role: 'radio', 'aria-label': anchorLabel(x, y), 'data-x': x, 'data-y': y }, h('span', 'mm-anchor-dot'));
    b.addEventListener('click', () => pick({ x, y }));
    cells.push(b);
  }));
  el.append(hl, ...cells);
  el.addEventListener('keydown', e => {
    const n = anchorMove(value(), e.key); if (!n) return;
    e.preventDefault(); e.stopPropagation();
    cells[ANCHOR_Y.indexOf(n.y) * 3 + ANCHOR_X.indexOf(n.x)].focus(); pick(n);
  });
  /* the highlight rides springs (parts/squish.ts): it stretches toward where it's going and thins across that, with a
     little overshoot. Grab it and drag; past the grid's edge it pulls out like rubber, and it lands on the nearest cell. */
  const pos = (v: AnchorValue) => { const l = ANCHOR_X.indexOf(v.x) * S.cell, t = ANCHOR_Y.indexOf(v.y) * S.cell; return { l, r: l + S.hl, t, b: t + S.hl }; };
  let ang = 0, cx = 0, cy = 0;
  const sq = squish((m, _t, press) => {
    // only a drag pulls it past the grid; a sprung move squishes against the edge instead
    const lim = (x: number) => Math.max(0, Math.min(2 * S.cell + S.hl, x));
    const n = el.classList.contains('mm-dragging') ? m : { l: lim(m.l), r: lim(m.r), t: lim(m.t), b: lim(m.b) };
    // the stretch measured along the line of travel; the highlight is drawn as a pill turned onto that line (at rest
    // it is round, so it stays unturned and draws exactly as before)
    cx = (n.l + n.r) / 2; cy = (n.t + n.b) / 2;
    const along = (n.r - n.l - S.hl) * Math.abs(Math.cos(ang)) + (n.b - n.t - S.hl) * Math.abs(Math.sin(ang));
    const len = Math.max(S.hl * .55, S.hl + along), thick = Math.max(S.hl * .55, S.hl - Math.max(0, along) * .35);
    hl.style.width = len.toFixed(2) + 'px'; hl.style.height = thick.toFixed(2) + 'px';
    hl.style.transform = `translate(${(cx - len / 2).toFixed(2)}px,${(cy - thick / 2).toFixed(2)}px) ${Math.abs(along) > .01 ? `rotate(${ang.toFixed(3)}rad) ` : ''}scale(${press.toFixed(4)})`;
  });
  const aim = (b: Box, snap = false) => {
    const x = (b.l + b.r) / 2 - cx, y = (b.t + b.b) / 2 - cy;
    if (Math.hypot(x, y) > .5) ang = Math.atan2(y, x);
    sq.to(b, snap);
  };
  const MAX = 2 * S.cell, D = S.cell * .45;
  const axis = (p: number): [number, number] => {
    let lo = p, hi = p + S.hl;
    if (lo < 0) { lo = rubber(lo, D); hi = Math.max(hi, S.hl * .7); }
    if (lo > MAX) { hi = MAX + S.hl + rubber(lo - MAX, D); lo = Math.min(lo, MAX + S.hl * .3); }
    return [lo, hi];
  };
  let fx = 0, fy = 0, placed = false;
  grab(el, {
    start: e => {
      const b = (e.target as Element).closest('.mm-anchor-cell');
      if (!b || b.getAttribute('aria-checked') !== 'true') return false;
      const t = pos(value()); fx = t.l; fy = t.t; sq.press(.8); return true;
    },
    move: (dx, dy) => { const [l, r] = axis(fx + dx), [t, b] = axis(fy + dy); aim({ l, r, t, b }); },
    end: dragged => {
      sq.press(1);
      if (!dragged) return;
      const n = sq.target, i = Math.round(Math.max(0, Math.min(MAX, (n.l + n.r - S.hl) / 2)) / S.cell), j = Math.round(Math.max(0, Math.min(MAX, (n.t + n.b - S.hl) / 2)) / S.cell);
      const v = { x: ANCHOR_X[i], y: ANCHOR_Y[j] }, cur = value();
      if (v.x !== cur.x || v.y !== cur.y) pick(v); else aim(pos(cur));
    },
  });
  return {
    el,
    apply() {
      const v = value();
      el.setAttribute('aria-label', label());
      cells.forEach(b => { const on = b.dataset.x === v.x && b.dataset.y === v.y; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
      // the first placement (and a detached element) jumps straight there
      aim(pos(v), !placed || !el.isConnected); placed = true;
    },
    destroy() { sq.destroy(); },
  };
}

/** a 14px picture of the grid with the chosen cell filled: the panel trigger's icon */
const glyph = (v: AnchorValue) => {
  let d = '';
  ANCHOR_Y.forEach((y, j) => ANCHOR_X.forEach((x, i) => {
    const on = x === v.x && y === v.y, cx = 2.5 + i * 4.5, cy = 2.5 + j * 4.5;
    d += on ? `<circle cx="${cx}" cy="${cy}" r="2.1" fill="currentColor"/>` : `<circle cx="${cx}" cy="${cy}" r=".9" fill="currentColor" opacity=".55"/>`;
  }));
  return `<svg viewBox="0 0 14 14" aria-hidden="true">${d}</svg>`;
};

export const anchor: Build = (c, ctx) => {
  c.hasValue = true;
  const val = () => (c.value = anchorNorm(c.value, c.cfg.value));
  const label = () => c.cfg.label ?? 'Anchor';
  const set = (v: AnchorValue) => { const cur = val(); if (cur.x === v.x && cur.y === v.y) return; c.value = v; c.apply(); ctx.emit(c, v); };

  /* display: 'panel': a trigger on the bar (its icon shows the choice) opening a big grid */
  if (c.cfg.display === 'panel') {
    const renderTrigger = trigger(c, ctx, undefined, () => glyph(val()));
    let big: ReturnType<typeof grid> | null = null;
    const paintIcon = () => { const ic = c.el.querySelector<HTMLElement>('.mm-ic'); if (ic && !c.cfg.icon) ic.innerHTML = glyph(val()); };
    c.render = () => { renderTrigger(); val(); paintIcon(); };
    c.apply = () => { paintIcon(); big?.apply(); };
    c.panel = {
      build(pc) {
        big = grid('panel', label, val, set);
        pc.replaceChildren(...[head(c.cfg.title, label())].filter(Boolean) as Node[], big.el);
        c.apply();
      },
      onOpen: pc => pc.querySelector<HTMLElement>('.mm-anchor-cell[aria-checked=true]'),
    };
    c.destroy = () => big?.destroy();
    return;
  }

  /* on the bar: the small grid is the item */
  const g = grid('bar', label, val, set);
  g.el.dataset.mmNodrag = ''; c.el = g.el; c.follow = false;
  c.render = () => { val(); };
  c.apply = () => g.apply();
  c.destroy = () => g.destroy();
};
