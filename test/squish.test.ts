import { afterEach, describe, expect, it, vi } from 'vitest';
import { createIsland } from '../src/core/index';

// happy-dom has no layout: every box is 0 wide until a test gives it a size, and resize observers fire only when told
const observers: { cb: ResizeObserverCallback; els: Element[] }[] = [];
class FakeRO {
  rec: { cb: ResizeObserverCallback; els: Element[] };
  constructor(cb: ResizeObserverCallback) { this.rec = { cb, els: [] }; observers.push(this.rec); }
  observe(el: Element) { this.rec.els.push(el); }
  unobserve() {}
  disconnect() { this.rec.els = []; }
}
const resized = () => observers.forEach(o => o.els.length && o.cb([], o as unknown as ResizeObserver));
const lay = (w: number, h: number) => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(w);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(h);
};

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); observers.length = 0; document.body.innerHTML = ''; });

describe('sprung marks built before they have a size', () => {
  it('the segmented thumb and the switch knob are placed once the control gets a size', () => {
    vi.stubGlobal('ResizeObserver', FakeRO);
    const host = document.createElement('div'); document.body.append(host);
    const isl = createIsland({ mode: 'inline', container: host, items: [
      { type: 'segmented', id: 'range', options: ['Day', 'Week'], value: 'Week' },
      { type: 'switch', id: 'snap', value: true },
    ] });
    const thumb = isl.el.querySelector<HTMLElement>('.mm-seg-thumb')!, knob = isl.el.querySelector<HTMLElement>('.mm-switch')!;
    expect(thumb.style.width).toBe('');
    expect(knob.style.getPropertyValue('--kl')).toBe('');

    lay(40, 22); resized();
    expect(thumb.style.width).toBe('40px');
    expect(knob.style.getPropertyValue('--kl')).toBe('21.00px');
  });

  it('a resize after the first placement moves the thumb and the knob straight there, without a spring', () => {
    vi.stubGlobal('ResizeObserver', FakeRO);
    const host = document.createElement('div'); document.body.append(host);
    const isl = createIsland({ mode: 'inline', container: host, items: [
      { type: 'segmented', id: 'range', options: ['Day', 'Week'], value: 'Week' },
      { type: 'switch', id: 'snap', value: true },
    ] });
    const thumb = isl.el.querySelector<HTMLElement>('.mm-seg-thumb')!, knob = isl.el.querySelector<HTMLElement>('.mm-switch')!;
    lay(40, 22); resized();
    expect(thumb.style.width).toBe('40px');

    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockReturnValue(10);
    lay(50, 24); resized();
    expect(thumb.style.width).toBe('50px');
    expect(thumb.style.transform).toContain('translateX(10.00px)');
    expect(knob.style.getPropertyValue('--kl')).toBe('29.00px');
  });

  it('a destroyed switch lets go of its window listener', () => {
    const add = vi.spyOn(window, 'addEventListener'), remove = vi.spyOn(window, 'removeEventListener');
    const host = document.createElement('div'); document.body.append(host);
    const isl = createIsland({ mode: 'inline', container: host, items: [{ type: 'switch', id: 'snap' }] });
    const blur = add.mock.calls.filter(([t]) => t === 'blur').map(([, f]) => f);
    isl.destroy();
    for (const f of blur) expect(remove.mock.calls.some(([t, g]) => t === 'blur' && g === f)).toBe(true);
  });
});
