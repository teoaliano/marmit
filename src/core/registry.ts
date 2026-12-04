/* What an app opts into. The engine ships with the bar's basics (button, separator, spacer, label, search, custom);
   every other control is a module the app imports and registers once with use(), so a bundle carries only the
   controls (and their styles) the app uses. The <script> and web-component builds register everything. */
import type { Build } from './parts/dom';
import type { IslandItemType } from './types';
import { addSheet, type Sheet } from './styles';

export interface Control {
  type: IslandItemType;
  build: Build;
  /** its stylesheets, added to the document once each (shared sheets are deduplicated) */
  css?: Sheet[];
}

/** an engine feature (detachable panels): `make` builds its part of an island */
export interface Feature<K extends string = string, Host = any, Part = any> {
  feature: K;
  make: (host: Host) => Part;
  css?: Sheet[];
}

const defs: Partial<Record<string, Control>> = {}, feats: Partial<Record<string, Feature>> = {};

/** Registers controls and features for every island on the page: `use(slider, menu, color, detach)`. */
export function use(...items: (Control | Feature | (Control | Feature)[])[]) {
  for (const c of items.flat()) {
    if ('feature' in c) feats[c.feature] = c; else defs[c.type] = c;
    c.css?.forEach(addSheet);
  }
}
export const registered = (type: string) => defs[type];
export const featureOf = (name: string) => feats[name];

/* ---------- icons by name ---------- */
const named: Record<string, string> = {};
/** Lets string slots name icons: `useIcons(icons)` or `useIcons({ star: '<svg…>' })`, then `icon: 'star'`. */
export function useIcons(set: Record<string, string>) { Object.assign(named, set); }

const tpl = typeof document !== 'undefined' ? document.createElement('template') : null;
/** a string slot: a registered icon name, SVG markup, or plain text */
export function stringSlot(v: string, into: HTMLElement) {
  if (named[v]) { into.innerHTML = named[v]; return; }
  if (/^\s*<svg[\s>]/i.test(v) && tpl) {
    tpl.innerHTML = v.trim();
    const svg = tpl.content.firstElementChild;
    if (svg) { svg.setAttribute('aria-hidden', 'true'); into.replaceChildren(svg); return; }
  }
  into.textContent = v;
}
