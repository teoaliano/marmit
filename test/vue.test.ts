import { describe, expect, it, vi } from 'vitest';
import { createApp, h } from 'vue';
import type { IslandOptions } from '../src/core/types';

const created: IslandOptions[] = [];
vi.mock('../src/core/island', async orig => {
  const real = await orig<typeof import('../src/core/island')>();
  return { ...real, createIsland: (o: IslandOptions) => { created.push(o); return real.createIsland(o); } };
});
const { Island } = await import('../src/vue/index');

describe('vue adapter', () => {
  it('passes the renderer option through to the island', () => {
    const root = document.createElement('div'); document.body.append(root);
    const app = createApp({ render: () => h(Island, { mode: 'inline', renderer: 'dom', items: [{ type: 'button', label: 'A' }] }) });
    app.mount(root);
    expect(created.at(-1)?.renderer).toBe('dom');
    app.unmount(); root.remove();
  });
});
