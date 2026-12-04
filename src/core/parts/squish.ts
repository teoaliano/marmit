/* squish: the slider's rubbery feel for controls whose chosen mark slides (the segmented thumb, the switch knob, the
   anchor highlight). The mark is a box whose four edges each ride their own spring. The edge in the direction of travel
   is stiffer than the one behind, so a move stretches the mark and lets it catch up with a little overshoot. A press
   squashes it, and dragging it past an end pulls it out like rubber (see `rubber`). One rAF loop runs only while it moves. */
import { isReduced } from '../physics';

/** rubber band: how far an overscroll of x px shows, flattening toward d (the slider's curve) */
export const rubber = (x: number, d: number) => Math.sign(x) * (1 - 1 / (Math.abs(x) * .55 / d + 1)) * d;

export interface Box { l: number; r: number; t: number; b: number }
interface S { x: number; v: number; t: number }
const LEAD = 1100, TRAIL = 420, EVEN = 700, Z = .62, PRESS_K = 900, PRESS_Z = .45;

/** a sprung box. `draw(now, target, press)` paints it; press is a scale, 1 at rest. */
export function squish(draw: (now: Box, target: Box, press: number) => void) {
  const mk = (): S => ({ x: 0, v: 0, t: 0 });
  const e = { l: mk(), r: mk(), t: mk(), b: mk() }, p: S = { x: 1, v: 0, t: 1 };
  let raf = 0, last = 0, placed = false, dx = 0, dy = 0;
  const go = (s: S, k: number, z: number, h: number) => { s.v += (k * (s.t - s.x) - 2 * Math.sqrt(k) * z * s.v) * h; s.x += s.v * h; };
  const rest = (s: S) => Math.abs(s.t - s.x) < .03 && Math.abs(s.v) < .6;
  const paint = () => draw({ l: e.l.x, r: e.r.x, t: e.t.x, b: e.b.x }, { l: e.l.t, r: e.r.t, t: e.t.t, b: e.b.t }, p.x);
  const settle = () => { for (const s of [e.l, e.r, e.t, e.b, p]) { s.x = s.t; s.v = 0; } };
  const frame = (now: number) => {
    const dt = Math.min(1 / 30, (now - last) / 1000 || 1 / 60); last = now;
    // leading edge stiff, trailing edge soft: the stretch
    const kl = dx < 0 ? LEAD : dx > 0 ? TRAIL : EVEN, kr = dx > 0 ? LEAD : dx < 0 ? TRAIL : EVEN;
    const kt = dy < 0 ? LEAD : dy > 0 ? TRAIL : EVEN, kb = dy > 0 ? LEAD : dy < 0 ? TRAIL : EVEN;
    for (let i = 0; i < 4; i++) {
      const h = dt / 4;
      go(e.l, kl, Z, h); go(e.r, kr, Z, h); go(e.t, kt, Z, h); go(e.b, kb, Z, h); go(p, PRESS_K, PRESS_Z, h);
    }
    if ([e.l, e.r, e.t, e.b, p].every(rest)) { settle(); dx = dy = 0; raf = 0; } else raf = requestAnimationFrame(frame);
    paint();
  };
  const kick = () => { if (isReduced()) { settle(); paint(); return; } if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  return {
    /** move to a box; the first call (or `snap`) jumps there */
    to(b: Box, snap = false) {
      const mx = b.l + b.r - e.l.t - e.r.t, my = b.t + b.b - e.t.t - e.b.t;
      if (Math.abs(mx) > .01) dx = Math.sign(mx);
      if (Math.abs(my) > .01) dy = Math.sign(my);
      e.l.t = b.l; e.r.t = b.r; e.t.t = b.t; e.b.t = b.b;
      if (!placed || snap) { placed = true; settle(); dx = dy = 0; paint(); return; }
      kick();
    },
    /** squash while held: 1 is rest, below 1 squeezes */
    press(f: number) { if (p.t === f) return; p.t = f; if (placed) kick(); },
    get target(): Box { return { l: e.l.t, r: e.r.t, t: e.t.t, b: e.b.t }; },
    destroy() { cancelAnimationFrame(raf); raf = 0; },
  };
}

/** a press-and-drag on a mark: `start` says whether this press grabs it, `move` gets the drag offset in px (dx, dy) once
    it passes 3px, `end` gets whether it was a drag. While dragging the pointer is captured, so the click that follows
    lands on `el` itself, not on an option under it; a click right after a drag is swallowed in any case. */
export function grab(el: HTMLElement, o: {
  start: (e: PointerEvent) => boolean; move: (dx: number, dy: number, e: PointerEvent) => void; end: (dragged: boolean) => void;
  angle?: () => number;
}) {
  let g: { id: number; x: number; y: number; moved: boolean } | null = null, swallow = false;
  el.addEventListener('pointerdown', e => {
    if (e.button || g || !o.start(e)) return;
    e.stopPropagation();
    g = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  });
  el.addEventListener('pointermove', e => {
    if (!g || e.pointerId !== g.id) return;
    let dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.moved) { if (Math.hypot(dx, dy) < 3) return; g.moved = true; el.setPointerCapture(e.pointerId); el.classList.add('mm-dragging'); }
    const a = o.angle?.() ?? 0;
    if (a) { const c = Math.cos(a), s = Math.sin(a); [dx, dy] = [dx * c + dy * s, -dx * s + dy * c]; }
    o.move(dx, dy, e);
  });
  const end = (e: PointerEvent) => {
    if (!g || e.pointerId !== g.id) return;
    const moved = g.moved; g = null; el.classList.remove('mm-dragging');
    if (moved) { swallow = true; setTimeout(() => { swallow = false; }, 0); }
    o.end(moved);
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('click', e => { if (swallow) { e.stopPropagation(); e.preventDefault(); swallow = false; } }, true);
}
