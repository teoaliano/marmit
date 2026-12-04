import base from './styles.css';

/** a stylesheet with its place in the cascade: sheets are written in rank order whatever order controls register in,
 *  so the result matches one stylesheet written top to bottom (the engine's own sheet is rank 0) */
export type Sheet = readonly [rank: number, css: string];
const sheets = new Map<string, number>([[base, 0]]);
let refs = 0, el: HTMLStyleElement | null = null;
const text = () => [...sheets].sort((a, b) => a[1] - b[1]).map(s => s[0]).join('');

/** the engine's own stylesheet (controls bring theirs when registered) */
export const styles: string = base;

/** adds a control's sheet: into the live <style> if the page already has one, else at the next injectStyles */
export function addSheet([rank, css]: Sheet) {
  if (sheets.has(css)) return;
  sheets.set(css, rank);
  if (el?.isConnected) el.textContent = text();
}

/** Adds the stylesheet to the document once, however many islands are mounted. */
export function injectStyles(doc: Document = document) {
  refs++;
  if (el?.isConnected || doc.getElementById('marmit-styles')) return;
  el = doc.createElement('style');
  el.id = 'marmit-styles';
  el.textContent = text();
  doc.head.prepend(el);   // first, so app styles win ties
}
export function releaseStyles() {
  if (--refs <= 0) { refs = 0; el?.remove(); el = null; }
}
