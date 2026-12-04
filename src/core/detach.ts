/* Detachable panels, opt-in with use(detach). A panel's heading gets window buttons and becomes two blobs on the
   panel's top edge; detaching moves the panel's own content into a floating window (so its state and listeners come
   along) while the panel shell melts back into the bar. The window drags by its heading, minimises to the heading,
   docks back or closes. Without it, panels keep a plain heading and stay on the bar. */
import { clamp } from './physics';
import { h, head, HEAD_OUT, headFlips, type Ctl } from './parts/dom';
import * as I from './icons';
import type { Feature } from './registry';
import css from './css/detach.css';

/** what the engine lends the feature */
export interface DetachHost {
  gid: string;
  root: HTMLElement;
  panelEl: HTMLElement;
  themeVars: string[];
  isOpen(c: Ctl): boolean;
  /** take the open panel off the bar in this frame: no retract animation */
  dropOpen(): void;
  /** forget cached inline styles on an element leaving the scaled panel box */
  forget(el: HTMLElement): void;
  openPanel(c: Ctl): void;
  changed(c: Ctl, detached: boolean): void;
}
export interface Detacher {
  root: HTMLElement;
  has(c: Ctl): boolean;
  /** dress a panel's heading (once per built panel) */
  head(c: Ctl): void;
  raise(c: Ctl): void;
  remove(c: Ctl): void;
  syncLook(): void;
  destroy(): void;
}

const px = (v: number) => v.toFixed(2) + 'px';

function make(host: DetachHost): Detacher {
  const { root, panelEl } = host;
  const floatRoot = h('div', 'mm mm-floats', { 'data-mode': 'float' });
  const floats = new Map<Ctl, { win: HTMLElement; x: number; y: number }>();
  const ib = (icon: string, label: string, cls: string, on: () => void) => {
    const b = h('button', 'mm-pact ' + cls, { type: 'button', 'aria-label': label, title: label });
    b.innerHTML = `<span class="mm-ic">${icon}</span>`;
    b.addEventListener('click', e => { e.stopPropagation(); on(); });
    b.addEventListener('pointerdown', e => e.stopPropagation());
    return b;
  };
  /** every detachable panel gets a heading with its window buttons; one the control drew itself is reused */
  function panelHead(c: Ctl) {
    if (!c.pc || c.cfg.detachable === false || c.pc.querySelector('.mm-pacts')) return;   // (a rebuilt panel loses them)
    let ph = c.pc.querySelector<HTMLElement>('.mm-ph');
    if (!ph) { ph = head(typeof c.cfg.title === 'string' ? c.cfg.title : undefined, c.cfg.label ?? '')!; c.pc.prepend(ph); }
    const acts = h('div', 'mm-pacts');
    acts.append(ib(I.detach, 'Detach panel', 'dk', () => detach(c)), ib(I.minus, 'Minimise', 'fl', () => minimise(c)),
      ib(I.dock, 'Dock back', 'fl', () => dock(c, true)), ib(I.close, 'Close', 'fl', () => dock(c, false)));
    // the heading becomes two blobs poking out above the panel's top edge: the title on the left, everything else
    // (a readout, the panel's own buttons, the window buttons) on the right
    const [title, ...rest] = [...ph.childNodes], right = h('div', 'mm-ph-r');
    right.append(...rest, acts);
    if (title instanceof HTMLElement) title.classList.add('mm-ph-t'); else ph.prepend(h('span', 'mm-ph-t'));
    ph.append(right); ph.classList.add('blobbed'); c.pc.classList.add('mm-pc-blob');
    // their material: a body that starts HEAD_OUT below the heading's top plus a blob behind each pill, melted by a tight goo
    const bg = h('div', 'mm-pc-bg', { 'aria-hidden': 'true' }), body = h('i', 'b'), bt = h('i'), br = h('i');
    bg.append(body, bt, br); bg.style.setProperty('--mm-head-goo', `url(#${host.gid}-h)`); c.pc.prepend(bg);
    // the title's text starts where the first row's content does (its label, or its leading icon)
    const alignTitle = (t: HTMLElement) => {
      const w = document.createTreeWalker(c.pc!, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: n =>
        n instanceof Element ? (n.matches('.mm-pc-bg, .mm-ph') ? NodeFilter.FILTER_REJECT : n.classList.contains('mm-ic') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP)
          : n.textContent!.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP });
      const box = (n: Node) => { if (n instanceof Element) return n.getBoundingClientRect(); const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect(); };
      let n: Node | null, rr: DOMRect | undefined;
      while ((n = w.nextNode())) { const b = box(n); if (b.width && b.height) { rr = b; break; } }   // skip hidden layers (a nested bar's filters)
      const tr = t.getBoundingClientRect(), hr = ph!.getBoundingClientRect(); if (!rr || !tr.width) return;
      const k = t.offsetWidth / tr.width;   // undo any scale the panel is drawn at
      // the pill keeps even padding round its text and shifts instead, so the text lands on the rows' text
      const pad = parseFloat(getComputedStyle(t).paddingRight) || 12;
      t.style.marginLeft = clamp((rr.left - hr.left) * k - pad, -6, 20) + 'px';
    };
    const lay = () => {
      const t = ph!.querySelector<HTMLElement>('.mm-ph-t');
      if (t) alignTitle(t);
      for (const [blob, el] of [[bt, t], [br, right]] as const) {
        if (!el || !el.offsetWidth) { blob.style.display = 'none'; continue; }
        blob.style.display = ''; blob.style.left = el.offsetLeft + 'px'; blob.style.top = el.offsetTop + 'px';
        blob.style.width = el.offsetWidth + 'px'; blob.style.height = el.offsetHeight + 'px';
      }
      if (c.pc!.classList.contains('below')) { body.style.top = '0'; body.style.bottom = c.pc!.offsetHeight - (ph!.offsetTop + ph!.offsetHeight - HEAD_OUT) + 'px'; }
      else { body.style.top = ph!.offsetTop + HEAD_OUT + 'px'; body.style.bottom = '0'; }
    };
    headFlips.set(c.pc, below => {
      if (c.pc!.classList.contains('below') === below) return false;
      c.pc!.classList.toggle('below', below);
      if (below) c.pc!.append(ph!); else bg.after(ph!);
      lay(); return true;
    });
    lay(); const ro = new ResizeObserver(lay); ro.observe(c.pc); ro.observe(right);
    const tEl = ph.querySelector<HTMLElement>('.mm-ph-t'); if (tEl) ro.observe(tEl);   // it shows only in a window
    ph.addEventListener('pointerdown', e => dragFloat(c, e));
  }
  function syncLook() {
    floatRoot.dataset.theme = root.dataset.theme;
    for (const v of [...host.themeVars, '--mm-z']) { const x = root.style.getPropertyValue(v); if (x) floatRoot.style.setProperty(v, x); else floatRoot.style.removeProperty(v); }
  }
  function placeFloat(f: { win: HTMLElement; x: number; y: number }) {
    const w = f.win.offsetWidth;
    f.x = clamp(f.x, 8 - w + 60, innerWidth - 60); f.y = clamp(f.y, 8, innerHeight - 40);
    f.win.style.transform = `translate(${px(f.x)},${px(f.y)})`;
  }
  function detach(c: Ctl) {
    if (!c.pc || floats.has(c)) return;
    const open = host.isOpen(c), r = (open ? panelEl : c.pc).getBoundingClientRect();
    headFlips.get(c.pc)?.(false);   // a window always wears its heading on top
    const win = h('div', 'mm-win', { role: 'dialog', 'aria-label': (typeof c.cfg.title === 'string' ? c.cfg.title : c.cfg.label) ?? 'Panel' });
    // one object, not two: the shell under the panel goes away in this same frame (no retract into the bar) and the
    // window takes its exact place at full opacity, then lifts a little, so the panel reads as picked up off the bar
    if (open) host.dropOpen();
    c.pc.style.transform = ''; host.forget(c.pc);   // it leaves the scaled panel box
    win.append(c.pc); c.pc.classList.add('on');
    syncLook(); if (!floatRoot.isConnected) document.body.append(floatRoot);
    floatRoot.append(win);
    const f = { win, x: r.left, y: r.top }; floats.set(c, f); placeFloat(f);
    c.el.classList.add('mm-detached');
    win.classList.add('in', 'lift'); win.addEventListener('animationend', () => win.classList.remove('lift'), { once: true });
    host.changed(c, true);
  }
  function raise(c: Ctl) {
    const f = floats.get(c); if (!f) return;
    f.win.classList.remove('min'); floatRoot.append(f.win);   // last child paints on top
    f.win.classList.remove('flash'); void f.win.offsetWidth; f.win.classList.add('flash');
  }
  function minimise(c: Ctl) { floats.get(c)?.win.classList.toggle('min'); }
  /** back into the bar: `reopen` docks it as the open panel; otherwise it's simply closed */
  function dock(c: Ctl, reopen: boolean) {
    const f = floats.get(c); if (!f || !c.pc) return;
    floats.delete(c); c.el.classList.remove('mm-detached');
    c.pc.classList.remove('on'); panelEl.append(c.pc); f.win.remove();
    if (!floats.size) floatRoot.remove();
    host.changed(c, false);
    if (reopen) host.openPanel(c); else c.trigger?.focus({ preventScroll: true });
  }
  function dragFloat(c: Ctl, e: PointerEvent) {
    const f = floats.get(c); if (!f || e.button) return;
    if ((e.target as Element).closest('button, input, [role=slider], [role=spinbutton]')) return;
    e.preventDefault(); raise(c); f.win.classList.remove('flash'); f.win.classList.add('dragging');
    const x0 = e.clientX - f.x, y0 = e.clientY - f.y, el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const mv = (ev: PointerEvent) => { f.x = ev.clientX - x0; f.y = ev.clientY - y0; placeFloat(f); };
    const up = () => { f.win.classList.remove('dragging'); el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }
  return {
    root: floatRoot,
    has: c => floats.has(c),
    head: panelHead,
    raise,
    remove(c) { const fl = floats.get(c); if (fl) { fl.win.remove(); floats.delete(c); if (!floats.size) floatRoot.remove(); } },
    syncLook: () => { if (floats.size) syncLook(); },
    destroy() { floats.forEach(f => f.win.remove()); floats.clear(); floatRoot.remove(); },
  };
}

export const detach: Feature<'detach', DetachHost, Detacher> = { feature: 'detach', make, css: [[30, css]] };
