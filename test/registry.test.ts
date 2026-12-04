import { describe, expect, it, afterEach } from 'vitest';
import { createIsland, use, transition, command, type Control } from '../src/core/index';
import { h } from '../src/core/controls';

afterEach(() => { document.body.innerHTML = ''; document.getElementById('marmit-styles')?.remove(); });

describe('registry', () => {
  it('names the missing registration for an unknown control', () => {
    expect(() => createIsland({ items: [{ type: 'nope' } as never] })).toThrow(/"nope" isn't registered/);
  });

  it('builds a registered control and writes its sheets in rank order, whatever order they register in', () => {
    const late: Control = { type: 'late' as never, build: c => { c.el = h('span', 'late'); }, css: [[90, '.z-late{}']] };
    const early: Control = { type: 'early' as never, build: c => { c.el = h('span', 'early'); }, css: [[5, '.a-early{}']] };
    use(late, early);
    const isl = createIsland({ mode: 'inline', container: document.body, items: [{ type: 'early' } as never, { type: 'late' } as never] });
    expect(document.querySelector('.mm .early')).toBeTruthy();
    const css = document.getElementById('marmit-styles')!.textContent!;
    expect(css.indexOf('.a-early{}')).toBeLessThan(css.indexOf('.z-late{}'));
    expect(css.indexOf('.mm-item')).toBeLessThan(css.indexOf('.a-early{}'));   // the engine's own sheet stays first
    isl.destroy();
  });

  it('gives the transition editor the slider rail and empty-list rules it draws, without other controls registered', () => {
    const own = (c: Control) => c.css!.map(s => s[1]).join('\n');
    expect(own(transition)).toMatch(/\.mm-slider\s*\{[^}]*position/);
    expect(own(transition)).toMatch(/\.mm-slider \.mm-knob\s*\{[^}]*width/);
    expect(own(transition)).toMatch(/\.mm-empty\s*\{/);
    expect(own(command)).toMatch(/\.mm-empty\s*\{/);
  });
});
