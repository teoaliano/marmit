/* The controls that ride on the bar, and the panels that grow out of it. Each control owns one element (placed on the
   bar by the engine) and, for panel triggers, builds the panel's content on demand. */
import { clamp } from './physics';
import type { IslandItem, IslandItemType, MenuEntry, OptionInput } from './types';
import { arrows, h, head, ic, opt, segLit, signature, trigger, type Build, type Ctl, type Ctx } from './parts/dom';
import { registered, type Control } from './registry';
import type { Sheet } from './styles';
import * as I from './icons';
import { fields as fieldsB } from './parts/fields';
import { anchor as anchorB } from './parts/anchor';
import { pad as padB } from './parts/pad';
import { transition as transitionB } from './parts/transition';
import { gradient as gradientB } from './parts/gradient';
import { color as colorB } from './parts/color';
import { sliderVariant } from './parts/slider';
import { knobs as knobsB } from './parts/knobs';
import segCss from './css/segmented.css';
import segLitCss from './css/seglit.css';
import switchCss from './css/switch.css';
import sliderCss from './css/slider.css';
import stepperCss from './css/stepper.css';
import dotsCss from './css/dots.css';
import fieldCss from './css/field.css';
import statusCss from './css/status.css';
import avatarsCss from './css/avatars.css';
import progressCss from './css/progress.css';
import rowsCss from './css/rows.css';
import tilesCss from './css/tiles.css';
import commandCss from './css/command.css';
import emptyCss from './css/empty.css';
import colorCss from './css/color.css';
import numCss from './parts/num.css';
import sliderPartCss from './parts/slider.css';
import fieldsPartCss from './parts/fields.css';
import anchorPartCss from './parts/anchor.css';
import padPartCss from './parts/pad.css';
import transitionPartCss from './parts/transition.css';
import gradientPartCss from './parts/gradient.css';
import colorPartCss from './parts/color.css';
import { grab, rubber, squish } from './parts/squish';
export { h, signature, type Build, type Ctl, type Ctx, type PanelDef } from './parts/dom';

/* ---------- helpers ---------- */
const fmtNum = (v: number, step: number) => {
  const d = Math.max(0, Math.min(6, (String(step).split('.')[1] || '').length));
  return v.toFixed(d);
};
const snapStep = (v: number, min: number, max: number, step: number) => clamp(Math.round((v - min) / step) * step + min, min, max);

/* ---------- controls ---------- */

const button: Build = (c, ctx) => {
  const el = h('button', 'mm-btn', { type: 'button' }), icon = h('span', 'mm-ic'); let badge = null as HTMLElement | null;
  el.append(icon); c.el = el; c.dent = true; c.drag = true;
  el.addEventListener('click', e => {
    if (c.cfg.toggle) { c.value = !c.value; c.apply(); ctx.emit(c, c.value); }
    c.cfg.onClick?.(e); ctx.action(c);
  });
  c.render = () => {
    const cfg = c.cfg;
    el.setAttribute('aria-label', cfg.label);
    el.classList.toggle('primary', cfg.variant === 'primary');
    ctx.slot(c.key + '/icon', cfg.icon ?? cfg.label?.slice(0, 1), icon);
    badge?.remove(); badge = null;
    if (cfg.badge !== undefined && cfg.badge !== false && cfg.badge !== 0 && cfg.badge !== '') {
      badge = h('b', 'mm-badge' + (cfg.badge === true ? ' dot' : ''), { 'aria-hidden': 'true' }, cfg.badge === true ? '' : String(cfg.badge));
      el.append(badge);
    }
  };
  c.hasValue = !!c.cfg.toggle; c.value = !!c.cfg.value;
  c.apply = () => { if (c.cfg.toggle) { el.classList.toggle('on', !!c.value); el.setAttribute('aria-pressed', String(!!c.value)); } else { el.classList.remove('on'); el.removeAttribute('aria-pressed'); } };
};

const pillB: Build = (c, ctx) => {
  const el = h('button', 'mm-pill', { type: 'button' }); c.el = el; c.dent = true; c.drag = true; c.follow = true;
  el.addEventListener('click', e => { c.cfg.onClick?.(e); ctx.action(c); });
  c.render = () => {
    ctx.dropSlots(c.key + '/');
    el.replaceChildren(); el.classList.toggle('solid', c.cfg.variant === 'solid');
    if (c.cfg.icon) { const i = h('span', 'mm-ic'); ctx.slot(c.key + '/icon', c.cfg.icon, i); el.append(i); }
    el.append(c.cfg.label);
  };
};

const separator: Build = c => { c.el = h('div', 'mm-sep', { role: 'separator', 'aria-orientation': 'vertical' }); c.fixedW = 9.5; c.follow = true; };
const spacer: Build = c => { c.el = h('div', '', { 'aria-hidden': 'true' }); c.render = () => { c.fixedW = c.cfg.size ?? 8; }; };
const label: Build = c => {
  const el = h('span', 'mm-label'); c.el = el; c.follow = true; c.drag = true;
  c.render = () => { el.textContent = c.cfg.text; el.classList.toggle('ink', c.cfg.muted === false); };
};

const segmentedB: Build = (c, ctx) => {
  const el = h('div', 'mm-seg', { role: 'radiogroup' }), thumb = h('i', 'mm-seg-thumb', { 'aria-hidden': 'true' });
  thumb.style.transition = 'none';   // the thumb rides springs (parts/squish.ts), not a CSS transition
  segLit(el, thumb);
  el.dataset.mmNodrag = '';
  c.el = el; c.follow = true; c.hasValue = true;
  arrows(el, 'button', b => b.click());
  const btns = () => [...el.querySelectorAll<HTMLElement>(':scope > button')];
  // stretched along the move, it thins a little across it (and squeezes while held), like the slider's rubber
  // the row's width, kept by the ResizeObserver below: the thumb reads it every frame it moves, and a layout read there
  // (after other controls' writes in the same frame) would force a layout
  let rowW = -1;
  const sq = squish((n, t, press) => {
    // only a drag pulls it past the track; a sprung move squishes against the end instead
    let { l, r } = n;
    if (!el.classList.contains('mm-dragging')) { const W = rowW >= 0 ? rowW : el.clientWidth; l = Math.max(0, l); r = Math.min(W || r, r); }
    const w = Math.max(4, r - l), s = Math.max(0, Math.min(.6, w / Math.max(1, t.r - t.l) - 1));
    thumb.style.width = w.toFixed(2) + 'px';
    thumb.style.transform = `translateX(${l.toFixed(2)}px) scaleY(${(press * (1 - s * .4)).toFixed(4)})`;
  });
  const box = (b: HTMLElement) => ({ l: b.offsetLeft, r: b.offsetLeft + b.offsetWidth, t: 0, b: 0 });
  // grab the chosen option and drag the thumb; past either end it pulls out like rubber; let go and it lands on the nearest
  let from = 0, wide = 0;
  grab(el, {
    angle: () => ctx.angleOf(c),
    start: e => {
      const b = (e.target as Element).closest('button');
      if (!b || b.getAttribute('aria-checked') !== 'true') return false;
      const t = sq.target; from = t.l; wide = t.r - t.l; sq.press(.86); return true;
    },
    move: dx => {
      const W = el.clientWidth, mid = from + dx + wide / 2;
      const over = btns().find(b => mid >= b.offsetLeft && mid < b.offsetLeft + b.offsetWidth), w = over?.offsetWidth ?? wide;
      let l = mid - w / 2, r = mid + w / 2;
      if (l < 0) { l = rubber(l, 7); r = Math.max(r, w * .6); }
      if (r > W) { r = W + rubber(r - W, 7); l = Math.min(l, W - w * .6); }
      sq.to({ l, r, t: 0, b: 0 });
    },
    end: dragged => {
      sq.press(1);
      if (!dragged) return;
      const t = sq.target, mid = (t.l + t.r) / 2;
      const near = btns().reduce<HTMLElement | null>((a, b) => !a || Math.abs(b.offsetLeft + b.offsetWidth / 2 - mid) < Math.abs(a.offsetLeft + a.offsetWidth / 2 - mid) ? b : a, null);
      const v = near?.dataset.v;
      if (v !== undefined && v !== c.value) { c.value = v; c.apply(); ctx.emit(c, c.value); } else c.apply();
    },
  });
  c.render = () => {
    ctx.dropSlots(c.key + '/');
    el.setAttribute('aria-label', c.cfg.label ?? 'Options');
    const opts = (c.cfg.options as OptionInput[]).map(opt);
    const bs = opts.map((o, i) => {
      const b = h('button', '', { type: 'button', role: 'radio', 'data-v': o.value });
      if (o.icon) { const s = h('span', 'mm-ic'); ctx.slot(`${c.key}/opt/${i}/icon`, o.icon, s); b.append(s); }
      if (o.label && !(o.icon && o.label === o.value && c.cfg.iconOnly)) b.append(o.label);
      b.addEventListener('click', () => { if (c.value !== o.value) { c.value = o.value; c.apply(); ctx.emit(c, c.value); } });
      return b;
    });
    el.replaceChildren(thumb, ...bs);
    if (c.value === undefined || !opts.some(o => o.value === c.value)) c.value = opts[0]?.value;
  };
  // the first placement, and any made before the row has a size, jumps; later choices spring
  let laid = false;
  const place = (snap = false) => {
    const on = btns().find(b => b.dataset.v === c.value);
    if (!on || !on.offsetWidth) return;
    sq.to(box(on), snap || !laid || !el.isConnected); laid = true;
  };
  // a row created hidden (offscreen, in a closed tab) is placed once it gets a size; a resize is not a choice, so it jumps
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { rowW = el.clientWidth; place(true); }) : null;
  ro?.observe(el);
  c.apply = () => {
    btns().forEach(b => { const v = b.dataset.v === c.value; b.setAttribute('aria-checked', String(v)); b.tabIndex = v ? 0 : -1; });
    place(); requestAnimationFrame(() => place());
  };
  c.destroy = () => { sq.destroy(); ro?.disconnect(); };
};

const switchB: Build = (c, ctx) => {
  const el = h('div', 'mm-labeled'), lab = h('span', 'mm-label'), b = h('button', 'mm-switch sq', { type: 'button', role: 'switch' });
  el.append(lab, b); c.el = el; c.follow = true; c.hasValue = true; c.drag = true; c.value = !!c.cfg.value;
  b.addEventListener('click', () => { c.value = !c.value; c.apply(); ctx.emit(c, c.value); });
  c.render = () => { lab.textContent = c.cfg.label ?? ''; lab.hidden = !c.cfg.label; b.setAttribute('aria-label', c.cfg.label ?? 'Toggle'); };
  /* the knob rides springs: held, it widens toward the other side; dragged, it follows and pulls out like rubber past
     either end; let go past the middle and it flips */
  const IN = 3, GROW = 5;
  // the switch's size, kept by the ResizeObserver below: the knob reads it every frame it moves (see the segmented row)
  let size: [number, number] | null = null;
  const dims = () => {
    const [bw, bh] = size ?? [b.offsetWidth, b.offsetHeight], W = bw || 38, k = (bh || 22) - 2 * IN;
    return { W, k, off: IN, on: W - IN - k };
  };
  const sq = squish((n, t, press) => {
    const w = n.r - n.l, s = Math.max(0, Math.min(.6, w / Math.max(1, t.r - t.l) - 1));
    let { l, r } = n;
    if (!b.classList.contains('mm-dragging')) { const { W } = dims(); l = Math.max(IN, l); r = Math.min(W - IN, r); }
    b.style.setProperty('--kl', l.toFixed(2) + 'px'); b.style.setProperty('--kw', Math.max(4, r - l).toFixed(2) + 'px');
    b.style.setProperty('--ks', (press * (1 - s * .25)).toFixed(4));
  });
  let held = false, laid = false;
  const rest = () => {
    const { k, off, on } = dims(), l = c.value ? on : off;
    return held ? (c.value ? { l: l - GROW, r: l + k, t: 0, b: 0 } : { l, r: l + k + GROW, t: 0, b: 0 }) : { l, r: l + k, t: 0, b: 0 };
  };
  let from = 0;
  grab(b, {
    angle: () => ctx.angleOf(c),
    start: () => { held = true; from = sq.target.l; sq.to(rest()); return true; },
    move: dx => {
      const { W, k, off, on } = dims(), w = k + GROW;
      let l = from + dx, r = l + w;
      if (l < off) { l = off + rubber(l - off, 4); r = Math.max(off + w * .7, r); }
      if (r > W - IN) { r = W - IN + rubber(r - (W - IN), 4); l = Math.min(l, on - GROW); }
      sq.to({ l, r, t: 0, b: 0 });
    },
    end: dragged => {
      held = false;
      if (dragged) {
        const { W } = dims(), t = sq.target, v = (t.l + t.r) / 2 > W / 2;
        if (v !== c.value) { c.value = v; c.apply(); ctx.emit(c, c.value); return; }
      }
      sq.to(rest());
    },
  });
  // keyboard presses never pointerdown, so `held` stays false for them
  const blur = () => { if (held) { held = false; sq.to(rest()); } };
  window.addEventListener('blur', blur);
  const place = (snap = false) => { if (!b.offsetWidth) return; sq.to(rest(), snap || !laid || !b.isConnected); laid = true; };
  // a switch created hidden (offscreen, in a closed tab) is placed once it gets a size; a resize is not a flip, so it jumps
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { size = [b.offsetWidth, b.offsetHeight]; place(true); }) : null;
  ro?.observe(b);
  c.apply = () => {
    b.setAttribute('aria-checked', String(!!c.value));
    place(); requestAnimationFrame(() => place());
  };
  c.destroy = () => { sq.destroy(); ro?.disconnect(); window.removeEventListener('blur', blur); };
};

/** a slider: fill (default), notched or knob; see parts/slider.ts */
const sliderB: Build = (c, ctx) => sliderVariant(c, ctx, c.cfg.variant ?? 'fill');

const stepperB: Build = (c, ctx) => {
  const el = h('div', 'mm-labeled'), lab = h('span', 'mm-label'), box = h('div', 'mm-stepper', { role: 'spinbutton', tabindex: 0 }),
    dn = h('button', '', { type: 'button', 'aria-label': 'Decrease', tabindex: -1 }, ic(I.minus)), out = h('span', 'mm-value'),
    up = h('button', '', { type: 'button', 'aria-label': 'Increase', tabindex: -1 }, ic(I.plus));
  box.append(dn, out, up); el.append(lab, box); c.el = el; c.follow = true; c.hasValue = true; c.drag = true;
  const lim = () => ({ min: c.cfg.min ?? -Infinity, max: c.cfg.max ?? Infinity, step: c.cfg.step ?? 1 });
  const by = (n: number) => { const { min, max, step } = lim(), v = clamp(+(((c.value as number) + n * step).toFixed(6)), min, max); if (v !== c.value) { c.value = v; c.apply(); ctx.emit(c, v); } };
  dn.addEventListener('click', () => by(-1)); up.addEventListener('click', () => by(1));
  box.addEventListener('keydown', e => {
    const d: Record<string, number> = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 };
    if (e.key in d) { e.preventDefault(); e.stopPropagation(); by(d[e.key]); }
  });
  c.render = () => {
    lab.textContent = c.cfg.label ?? ''; lab.hidden = !c.cfg.label; box.setAttribute('aria-label', c.cfg.label ?? 'Value');
    if (typeof c.value !== 'number') c.value = c.cfg.value ?? Math.max(0, lim().min);
  };
  c.apply = () => {
    const { min, max, step } = lim(), v = c.value as number, txt = c.cfg.format ? c.cfg.format(v) : fmtNum(v, step);
    out.textContent = txt; box.setAttribute('aria-valuenow', String(v)); box.setAttribute('aria-valuetext', txt);
    (dn as HTMLButtonElement).disabled = v <= min; (up as HTMLButtonElement).disabled = v >= max;
  };
};

const dots = (thumbs: boolean): Build => (c, ctx) => {
  const el = h('div', 'mm-dots', { role: 'radiogroup' }); c.el = el; c.follow = true; c.hasValue = true;
  arrows(el, 'button', b => b.click());
  c.render = () => {
    el.setAttribute('aria-label', c.cfg.label ?? (thumbs ? 'Images' : 'Colours'));
    const os = (c.cfg.options as any[]).map(o => typeof o === 'string' ? { value: o, src: o, label: undefined } : o);
    el.replaceChildren(...os.map((o, i) => {
      const b = h('button', 'mm-dot', { type: 'button', role: 'radio', 'data-v': o.value, 'aria-label': o.label ?? (thumbs ? `Image ${i + 1}` : o.value) });
      b.style.setProperty('--c', thumbs ? `url("${String(o.src).replace(/"/g, '%22')}")` : o.value);
      b.addEventListener('click', () => { if (c.value !== o.value) { c.value = o.value; c.apply(); ctx.emit(c, c.value); } });
      return b;
    }));
    if (c.value === undefined) c.value = os[0]?.value;
  };
  c.apply = () => el.querySelectorAll<HTMLElement>('button').forEach(b => { const v = b.dataset.v === c.value; b.setAttribute('aria-checked', String(v)); b.tabIndex = v ? 0 : -1; });
};

const fieldB: Build = (c, ctx) => {
  const el = h('label', 'mm-field'), icon = h('span', 'mm-ic'), input = h('input', '', { type: 'text', spellcheck: 'false' });
  el.append(icon, input); el.dataset.mmNodrag = ''; c.el = el; c.follow = true; c.hasValue = true; c.value = c.cfg.value ?? '';
  input.addEventListener('input', () => { c.value = input.value; ctx.emit(c, c.value); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') c.cfg.onSubmit?.(input.value); e.stopPropagation(); });
  c.render = () => {
    el.style.width = (c.cfg.width ?? 160) + 'px'; input.placeholder = c.cfg.placeholder ?? ''; input.setAttribute('aria-label', c.cfg.label ?? c.cfg.placeholder ?? 'Text');
    ctx.slot(c.key + '/icon', c.cfg.icon === undefined ? I.search : c.cfg.icon, icon); icon.hidden = c.cfg.icon === null;
  };
  c.apply = () => { if (input.value !== c.value) input.value = String(c.value ?? ''); };
};

const search: Build = (c, ctx) => {
  const el = h('div', 'mm-search', { role: 'button', tabindex: 0, 'aria-expanded': 'false' }), input = h('input', '', { type: 'text', tabindex: -1, spellcheck: 'false' });
  el.append(ic(I.search), input); c.el = el; c.follow = false; c.hasValue = true; c.open = false; c.value = c.cfg.value ?? ''; c.dent = true; c.drag = true;
  (c as any).input = input;
  el.addEventListener('pointerdown', e => { if (c.open && e.target !== input) { e.preventDefault(); input.focus({ preventScroll: true }); } });
  el.addEventListener('click', () => { if (!c.open) ctx.setSearch(c, true); });
  el.addEventListener('keydown', e => { if (!c.open && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ctx.setSearch(c, true); } });
  input.addEventListener('input', () => { c.value = input.value; ctx.emit(c, c.value); });
  input.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape') { ctx.setSearch(c, false); el.focus({ preventScroll: true }); }
    if (e.key === 'Enter') c.cfg.onSubmit?.(input.value);
  });
  input.addEventListener('blur', () => setTimeout(() => { if (c.open && !input.value && document.activeElement !== input) ctx.setSearch(c, false); }, 0));
  c.render = () => { input.placeholder = c.cfg.placeholder ?? 'Search'; el.setAttribute('aria-label', c.cfg.label ?? 'Search'); input.setAttribute('aria-label', c.cfg.label ?? 'Search'); };
  c.apply = () => { if (input.value !== c.value) input.value = String(c.value ?? ''); };
};

const statusB: Build = c => {
  const el = h('span', 'mm-status', { role: 'status' }); c.el = el; c.follow = true; c.drag = true;
  c.render = () => {
    el.textContent = c.cfg.label; el.classList.toggle('pulse', c.cfg.pulse !== false);
    const t = c.cfg.tone ?? 'success'; el.style.setProperty('--tone', t === 'neutral' ? 'var(--mm-muted)' : `var(--mm-${t})`);
  };
};

const avatarsB: Build = c => {
  const el = h('div', 'mm-avatars', { role: 'group' }); c.el = el; c.follow = true; c.drag = true;
  const COLORS = ['#facc15', '#38bdf8', '#fb923c', '#a3e635', '#f472b6', '#a78bfa'];
  c.render = () => {
    const ps = c.cfg.people as { name: string; initials?: string; src?: string; color?: string }[], max = c.cfg.max ?? 3, shown = ps.slice(0, ps.length > max ? max - 1 : max);
    el.setAttribute('aria-label', ps.map(p => p.name).join(', '));
    el.replaceChildren(...shown.map((p, i) => {
      const s = h('span', '', { title: p.name });
      if (p.src) s.style.setProperty('--c', `url("${p.src.replace(/"/g, '%22')}")`); else { s.style.setProperty('--c', p.color ?? COLORS[i % COLORS.length]); s.textContent = p.initials ?? p.name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase(); }
      return s;
    }));
    if (ps.length > shown.length) el.append(h('span', 'more', { title: ps.slice(shown.length).map(p => p.name).join(', ') }, '+' + (ps.length - shown.length)));
  };
};

const progressB: Build = (c, ctx) => {
  const el = h('div', 'mm-ring', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100 }), num = h('span');
  el.innerHTML = '<svg viewBox="0 0 28 28"><circle cx="14" cy="14" r="11"/><circle class="arc" cx="14" cy="14" r="11" stroke-linecap="round" stroke-dasharray="69.12" stroke-dashoffset="69.12"/></svg>';
  el.append(num); c.el = el; c.hasValue = true; c.value = c.cfg.value ?? 0; c.drag = true;
  el.addEventListener('click', e => { if (c.cfg.onClick) { c.cfg.onClick(e); ctx.action(c); } });
  c.render = () => { el.setAttribute('aria-label', c.cfg.label ?? 'Progress'); el.classList.toggle('clickable', !!c.cfg.onClick); num.hidden = c.cfg.showValue === false; c.dent = !!c.cfg.onClick; };
  c.apply = () => {
    const f = clamp(Number(c.value) || 0, 0, 1);
    (el.querySelector('.arc') as SVGElement).style.strokeDashoffset = String(69.12 * (1 - f));
    num.textContent = String(Math.round(f * 100)); el.setAttribute('aria-valuenow', String(Math.round(f * 100)));
  };
};

const custom: Build = (c, ctx) => {
  const el = h('div', 'mm-custom'); c.el = el; c.follow = false;
  c.render = () => {
    c.drag = !!c.cfg.draggable; if (!c.drag) el.dataset.mmNodrag = ''; else delete el.dataset.mmNodrag;
    c.fixedW = c.cfg.width; if (c.cfg.width) el.style.width = c.cfg.width + 'px';
    if (c.cfg.label) el.setAttribute('aria-label', c.cfg.label);
    ctx.slot(c.key + '/render', c.cfg.render, el);
  };
};

function rowsKeys(root: HTMLElement) { arrows(root, '[data-mm-focus]'); }

const menuB: Build = (c, ctx) => {
  const renderTrigger = trigger(c, ctx);
  c.render = () => renderTrigger();
  c.panel = {
    build(pc) {
      ctx.dropSlots(c.key + '/p/');
      const list = h('div', 'mm-rows', { role: 'menu', 'aria-label': c.cfg.label });
      (c.cfg.items as (MenuEntry | 'separator')[]).forEach((m, i) => {
        if (m === 'separator') { list.append(h('div', 'mm-rsep', { role: 'separator' })); return; }
        const row = h('button', 'mm-row' + (m.danger ? ' danger' : ''), { type: 'button', role: m.checked !== undefined ? 'menuitemcheckbox' : 'menuitem', 'data-mm-focus': '', 'aria-disabled': m.disabled ? 'true' : undefined, 'aria-checked': m.checked !== undefined ? String(m.checked) : undefined });
        if (m.checked !== undefined) row.append(Object.assign(ic(I.check), { className: 'mm-ic mm-check' }));
        if (m.icon) { const s = h('span', 'mm-ic'); ctx.slot(`${c.key}/p/${i}/icon`, m.icon, s); row.append(s); }
        row.append(h('span', 'mm-rl', {}, m.label));
        if (m.shortcut) row.append(h('kbd', '', {}, m.shortcut)); else if (m.hint) row.append(h('span', 'mm-hint', {}, m.hint));
        row.addEventListener('click', () => {
          const cur = (c.cfg.items as (MenuEntry | 'separator')[])[i]; if (cur === 'separator' || cur?.disabled) return;
          cur?.onSelect?.(); ctx.action(c, cur.id ?? cur.label); if (c.cfg.closeOnSelect !== false) ctx.closePanel(true);
        });
        list.append(row);
      });
      rowsKeys(list);
      const hd = c.cfg.title ? head(c.cfg.title, c.cfg.label) : null;
      pc.replaceChildren(...(hd ? [hd] : []), list);
    },
    onOpen: pc => pc.querySelector<HTMLElement>('[data-mm-focus]'),
  };
};

const selectB: Build = (c, ctx) => {
  c.hasValue = true;
  const opts = () => (c.cfg.options as OptionInput[]).map(opt);
  const renderTrigger = trigger(c, ctx, () => opts().find(o => o.value === c.value)?.label ?? c.cfg.label);
  c.render = () => { if (c.value === undefined || !opts().some(o => o.value === c.value)) c.value = opts()[0]?.value; renderTrigger(); };
  c.apply = () => {
    renderTrigger();
    c.pc?.querySelectorAll<HTMLElement>('[data-v]').forEach(r => r.setAttribute('aria-checked', String(r.dataset.v === c.value)));
  };
  c.panel = {
    build(pc) {
      ctx.dropSlots(c.key + '/p/');
      const list = h('div', 'mm-rows', { role: 'menu', 'aria-label': c.cfg.label });
      opts().forEach((o, i) => {
        const row = h('button', 'mm-row', { type: 'button', role: 'menuitemradio', 'data-mm-focus': '', 'data-v': o.value, 'aria-checked': String(o.value === c.value) });
        row.append(Object.assign(ic(I.check), { className: 'mm-ic mm-check' }));
        if (o.icon) { const s = h('span', 'mm-ic'); ctx.slot(`${c.key}/p/${i}/icon`, o.icon, s); row.append(s); }
        row.append(h('span', 'mm-rl', {}, o.label ?? o.value));
        row.addEventListener('click', () => { if (c.value !== o.value) { c.value = o.value; c.apply(); ctx.emit(c, c.value); } ctx.closePanel(true); });
        list.append(row);
      });
      rowsKeys(list);
      const hd = c.cfg.title ? head(c.cfg.title, c.cfg.label) : null;
      pc.replaceChildren(...(hd ? [hd] : []), list);
    },
    onOpen: pc => pc.querySelector<HTMLElement>('[aria-checked=true]') ?? pc.querySelector<HTMLElement>('[data-mm-focus]'),
  };
};

const gridB: Build = (c, ctx) => {
  const renderTrigger = trigger(c, ctx);
  c.render = () => renderTrigger();
  c.panel = {
    build(pc) {
      ctx.dropSlots(c.key + '/p/');
      const g = h('div', 'mm-tiles', { role: 'menu', 'aria-label': c.cfg.label });
      g.style.setProperty('--cols', String(c.cfg.columns ?? Math.min(3, c.cfg.items.length)));
      (c.cfg.items as any[]).forEach((t, i) => {
        const b = h('button', 'mm-tile', { type: 'button', role: 'menuitem', 'data-mm-focus': '' }), s = h('span', 'mm-ic');
        ctx.slot(`${c.key}/p/${i}/icon`, t.icon, s); b.append(s, t.label);
        b.addEventListener('click', () => { const t = c.cfg.items[i]; t?.onSelect?.(); if (t) ctx.action(c, t.id ?? t.label); if (c.cfg.closeOnSelect !== false) ctx.closePanel(true); });
        g.append(b);
      });
      rowsKeys(g);
      const hd = head(c.cfg.title, c.cfg.label);
      pc.replaceChildren(...(hd ? [hd] : []), g);
    },
    onOpen: pc => pc.querySelector<HTMLElement>('[data-mm-focus]'),
  };
};

const commandB: Build = (c, ctx) => {
  const renderTrigger = trigger(c, ctx);
  c.render = () => renderTrigger();
  let input: HTMLInputElement, list: HTMLElement, empty: HTMLElement;
  const filter = () => {
    const q = input.value.trim().toLowerCase(); let n = 0, first = null as HTMLElement | null;
    list.querySelectorAll<HTMLElement>('.mm-row').forEach(r => {
      const show = !q || (r.dataset.k ?? '').includes(q); r.hidden = !show; r.classList.remove('active');
      if (show) { n++; first ??= r; }
    });
    (first as HTMLElement | null)?.classList.add('active'); empty.hidden = n > 0;
    c.cfg.onQuery?.(input.value);
  };
  const pick = (i: number) => { const t = c.cfg.items[i]; t?.onSelect?.(); if (t) ctx.action(c, t.id ?? t.label); ctx.closePanel(true); };
  c.panel = {
    build(pc) {
      ctx.dropSlots(c.key + '/p/');
      input = h('input', '', { type: 'text', placeholder: c.cfg.placeholder ?? 'Search', 'aria-label': c.cfg.label, spellcheck: 'false' });
      const box = h('div', 'mm-cmd', {}, ic(I.search), input);
      list = h('div', 'mm-rows', { role: 'listbox', 'aria-label': c.cfg.label });
      empty = h('div', 'mm-empty', {}, c.cfg.empty ?? 'No results'); empty.hidden = true;
      (c.cfg.items as any[]).forEach((it, i) => {
        const row = h('button', 'mm-row', { type: 'button', role: 'option', 'data-mm-focus': '', 'data-i': i, 'data-k': [it.label, it.hint, ...(it.keywords ?? [])].filter(Boolean).join(' ').toLowerCase() });
        if (it.icon) { const s = h('span', 'mm-ic'); ctx.slot(`${c.key}/p/${i}/icon`, it.icon, s); row.append(s); }
        row.append(h('span', 'mm-rl', {}, it.label));
        if (it.hint) row.append(h('span', 'mm-hint', {}, it.hint));
        row.addEventListener('click', () => pick(i));
        list.append(row);
      });
      input.addEventListener('input', filter);
      input.addEventListener('keydown', e => {
        const rows = [...list.querySelectorAll<HTMLElement>('.mm-row:not([hidden])')], i = rows.findIndex(r => r.classList.contains('active'));
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault(); e.stopPropagation(); rows[i]?.classList.remove('active');
          const n = rows[(i + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length]; n?.classList.add('active'); n?.scrollIntoView?.({ block: 'nearest' });
        } else if (e.key === 'Enter') { e.preventDefault(); const r = rows[Math.max(0, i)]; if (r) pick(+r.dataset.i!); }
      });
      const hd = c.cfg.title ? head(c.cfg.title, c.cfg.label) : null;
      pc.replaceChildren(...(hd ? [hd] : []), box, list, empty);
      filter();
    },
    onOpen: () => { if (input) { input.value = ''; filter(); } return input; },
  };
};

const panelB: Build = (c, ctx) => {
  const renderTrigger = trigger(c, ctx);
  c.render = () => renderTrigger();
  c.panel = {
    build(pc) {
      const body = h('div', 'mm-custom'), hd = c.cfg.title ? head(c.cfg.title, c.cfg.label) : null;
      pc.replaceChildren(...(hd ? [hd] : []), body);
      ctx.slot(c.key + '/p/content', c.cfg.content, body);
    },
    onOpen: pc => pc.querySelector<HTMLElement>('input,button,[tabindex]:not([tabindex="-1"]),select,textarea,a[href]'),
  };
};

/* the bar's basics, always there */
const CORE: Partial<Record<IslandItemType, Build>> = { button, separator, spacer, label, search, custom };

const def = (type: IslandItemType, build: Build, css?: Sheet[]): Control => ({ type, build, css });
/* each sheet's rank keeps the order they had as one stylesheet: the controls' rules (10–24) came after the engine's,
   detachable panels (30, in detach.ts) after those, then the editors' sheets (40–47) */
// no spreads or shared arrays in these: a bundler must see each definition as pure to drop the unused ones
export const pill = /* @__PURE__ */ def('pill', pillB);
export const segmented = /* @__PURE__ */ def('segmented', segmentedB, [[10, segCss], [11, segLitCss]]);
export const toggleSwitch = /* @__PURE__ */ def('switch', switchB, [[12, switchCss]]);
export const slider = /* @__PURE__ */ def('slider', sliderB, [[13, sliderCss], [40, numCss], [41, sliderPartCss]]);
export const stepper = /* @__PURE__ */ def('stepper', stepperB, [[14, stepperCss]]);
export const swatches = /* @__PURE__ */ def('swatches', /* @__PURE__ */ dots(false), [[15, dotsCss]]);
export const thumbs = /* @__PURE__ */ def('thumbs', /* @__PURE__ */ dots(true), [[15, dotsCss]]);
export const field = /* @__PURE__ */ def('field', fieldB, [[16, fieldCss]]);
export const status = /* @__PURE__ */ def('status', statusB, [[17, statusCss]]);
export const avatars = /* @__PURE__ */ def('avatars', avatarsB, [[18, avatarsCss]]);
export const progress = /* @__PURE__ */ def('progress', progressB, [[19, progressCss]]);
export const menu = /* @__PURE__ */ def('menu', menuB, [[20, rowsCss]]);
export const select = /* @__PURE__ */ def('select', selectB, [[20, rowsCss]]);
export const grid = /* @__PURE__ */ def('grid', gridB, [[21, tilesCss]]);
export const command = /* @__PURE__ */ def('command', commandB, [[20, rowsCss], [23, commandCss], [24, emptyCss]]);
export const panel = /* @__PURE__ */ def('panel', panelB);
export const color = /* @__PURE__ */ def('color', colorB, [[10, segCss], [11, segLitCss], [40, numCss], [22, colorCss], [47, colorPartCss]]);
export const fields = /* @__PURE__ */ def('fields', fieldsB, [[40, numCss], [42, fieldsPartCss]]);
export const anchor = /* @__PURE__ */ def('anchor', anchorB, [[43, anchorPartCss]]);
export const pad = /* @__PURE__ */ def('pad', padB, [[40, numCss], [44, padPartCss]]);
export const transition = /* @__PURE__ */ def('transition', transitionB, [[10, segCss], [11, segLitCss], [13, sliderCss], [20, rowsCss], [24, emptyCss], [40, numCss], [45, transitionPartCss]]);
export const gradient = /* @__PURE__ */ def('gradient', gradientB, [[10, segCss], [11, segLitCss], [40, numCss], [46, gradientPartCss]]);
export const knobs = /* @__PURE__ */ def('knobs', knobsB, [[13, sliderCss], [40, numCss], [41, sliderPartCss]]);

export function createControl(key: string, cfg: IslandItem, ctx: Ctx): Ctl {
  const c = {
    key, type: cfg.type, cfg, el: null as unknown as HTMLElement, w: 32, follow: false, dent: false, drag: false,
    hasValue: false, sig: '', x: 0, y: 0, angle: 0, u: 0,
    apply() {}, render() {},
  } as Ctl;
  const build = CORE[cfg.type] ?? registered(cfg.type)?.build;
  if (!build) throw new Error(`[marmit] "${(cfg as { type: string }).type}" isn't registered: import it from marmit and call use(${(cfg as { type: string }).type === 'switch' ? 'toggleSwitch' : (cfg as { type: string }).type}) once`);
  build(c, ctx);
  if (c.hasValue && 'value' in cfg && (cfg as { value?: unknown }).value !== undefined) c.value = (cfg as { value?: unknown }).value;
  c.el.classList.add('mm-item');
  c.sig = signature(cfg as unknown as Record<string, unknown>);
  c.render(); c.apply();
  return c;
}

/** apply a new config to an existing control; returns true if its size may have changed */
export function updateControl(c: Ctl, cfg: IslandItem) {
  const prevValue = c.cfg.value;
  c.cfg = cfg;
  const sig = signature(cfg as unknown as Record<string, unknown>);
  let changed = false;
  if (sig !== c.sig) { c.sig = sig; c.render(); changed = true; if (c.panel && c.pc) c.panel.build(c.pc); }
  const v = (cfg as { value?: unknown }).value;
  if (c.hasValue && v !== undefined && v !== prevValue && v !== c.value) { c.value = v; changed = true; }
  c.apply();
  return changed;
}

/** every slot key a config list will ask for, with its value: adapters use this to render portals during render */
export function collectSlots(items: IslandItem[], visit: (key: string, value: unknown) => void) {
  items.forEach((it, idx) => {
    const k = itemKey(it, idx), a = it as any;
    const v = (sub: string, val: unknown) => { if (val !== undefined && val !== null) visit(k + sub, val); };
    switch (it.type) {
      case 'button': v('/icon', a.icon); break;
      case 'pill': v('/icon', a.icon); break;
      case 'segmented': (a.options as OptionInput[]).forEach((o, i) => typeof o === 'object' && v(`/opt/${i}/icon`, o.icon)); break;
      case 'field': v('/icon', a.icon); break;
      case 'custom': v('/render', a.render); break;
      case 'pad': case 'transition': case 'gradient': case 'knobs': v('/t/icon', a.icon); break;
      case 'anchor': if (a.display === 'panel') v('/t/icon', a.icon); break;
      case 'menu': case 'grid': case 'command': case 'color': case 'select': case 'panel':
        v('/t/icon', a.icon);
        if (it.type === 'panel') v('/p/content', a.content);
        else if (it.type === 'select') (a.options as OptionInput[]).forEach((o, i) => typeof o === 'object' && v(`/p/${i}/icon`, o.icon));
        else if (it.type !== 'color') (a.items as any[]).forEach((m, i) => m && typeof m === 'object' && v(`/p/${i}/icon`, m.icon));
        break;
    }
  });
}
export const itemKey = (it: IslandItem, idx: number) => it.id ?? `${it.type}#${idx}`;

/** values the core draws itself; anything else goes to the framework adapter */
export const isNative = (v: unknown) => v == null || v === false || typeof v === 'string' || typeof v === 'number' || typeof v === 'function' || (typeof Node !== 'undefined' && v instanceof Node);

/** inline style for an adapter's host element, per mode */
export const hostStyle = (mode: string | undefined) => mode === 'inline' ? 'display:contents' : mode === 'contained' ? 'position:absolute;inset:0;pointer-events:none' : 'display:none';
