// Development-only stress data: showcase.html?data=worst|empty|one|huge swaps the config of the controls this branch
// touches (segmented, switch, anchor, the value-reserving sliders, panel headings) for values a real app could pass.
// Variants keep their count, so every state that points at a variant index still finds one.
(() => {
  const data = new URLSearchParams(location.search).get('data');
  if (!data) return;
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const stops = n => Array.from({ length: n }, (_, i) => ({ at: Math.round(i * 100 / (n - 1)), color: `hsl(${i * 360 / n} 70% 55%)` }));
  const SETS = {
    worst: {
      'a-segment': { variants: [
        { type: 'segmented', options: ['Aujourd’hui', 'Cette semaine', 'Paramètres de confidentialité'], value: 'Paramètres de confidentialité' },
        { type: 'segmented', options: [{ value: 'a', icon: 'grid', label: 'Benachrichtigungseinstellungen' }, { value: 'b', icon: 'frame', label: 'J' }], value: 'a' }] },
      segmented: {
        variants: [
          { type: 'segmented', options: ['Aujourd’hui', 'Cette semaine', 'Paramètres de confidentialité'], value: 'Cette semaine' },
          { type: 'segmented', options: [{ value: 'a', icon: 'grid', label: 'Benachrichtigungseinstellungen' }, { value: 'b', icon: 'frame', label: 'J' }, { value: 'c', icon: 'text', label: 'Text' }], value: 'a' },
          { type: 'segmented', options: ['S', 'M', 'L', 'XL', 'XXL'], value: 'Quarter', disabled: true }],
        live: [
          { type: 'segmented', id: 'range', label: 'Range', options: ['Aujourd’hui', 'Cette semaine', 'Paramètres de confidentialité'], value: 'Paramètres de confidentialité' },
          { type: 'segmented', id: 'size', label: 'Size', options: ['S', 'M', 'L', 'XL', 'XXL'], value: 'Quarter' },
          { type: 'switch', id: 'snap', label: 'Benachrichtigungseinstellungen', value: true }],
      },
      switch: {
        variants: [
          { type: 'switch', label: 'Benachrichtigungseinstellungen', value: true },
          { type: 'switch', label: 'J', value: false },
          { type: 'switch', disabled: true }],
        live: [
          { type: 'switch', id: 'long', label: 'Snap to pixel grid while dragging layers', value: true },
          { type: 'switch', id: 'none', value: false },
          { type: 'switch', id: 'j', label: 'J', value: true }],
      },
      anchor: {
        variants: [
          { type: 'anchor', value: { x: 'center', y: 'center' } },
          { type: 'anchor', value: { x: 'left', y: 'top' } },
          { type: 'anchor', value: { x: 'right', y: 'bottom' }, disabled: true },
          { type: 'anchor', display: 'panel', label: 'Transform origin', title: 'Paramètres de confidentialité et de sécurité', value: { x: 'left', y: 'top' } },
          { type: 'anchor', display: 'panel', label: 'Transform origin for rotation', trigger: 'pill', value: { x: 'center', y: 'bottom' } }],
        live: [
          { type: 'anchor', id: 'align', label: 'Benachrichtigungseinstellungen', value: { x: 'center', y: 'center' } },
          { type: 'separator' },
          { type: 'anchor', id: 'origin', display: 'panel', label: 'Origin', title: 'Paramètres de confidentialité et de sécurité', value: { x: 'left', y: 'top' } },
          { type: 'anchor', id: 'pin', display: 'panel', label: 'Transform origin for rotation', trigger: 'pill', value: { x: 'right', y: 'bottom' } }],
      },
      'slider-knob': {
        variants: [
          { type: 'slider', variant: 'knob', label: 'Gain', value: -10.5, min: -24, max: 24, step: .1, unit: 'dB' },
          { type: 'slider', variant: 'knob', label: 'Low-frequency oscillator depth', value: 1284, min: 20, max: 20000, step: 1, unit: 'Hz' },
          { type: 'slider', variant: 'knob', label: 'Q', value: 1, min: 1, max: 8, step: 1, unit: 'semitones' },
          { type: 'slider', variant: 'knob', value: .1 + .2, min: 0, max: 1, step: .01, showValue: false }],
        live: [
          { type: 'slider', variant: 'knob', id: 'gain', label: 'Gain', value: -10.5, min: -24, max: 24, step: .1, unit: 'dB' },
          { type: 'separator' },
          { type: 'slider', variant: 'knob', id: 'freq', label: 'Cutoff', value: 1284, min: 20, max: 20000, step: 1, unit: 'Hz',
            format: v => new Intl.NumberFormat('de-DE').format(v) },
          { type: 'slider', variant: 'knob', id: 'semi', label: 'Q', value: 1, min: 1, max: 8, step: 1, unit: 'semitones' }],
      },
      'slider-notched': {
        variants: [
          { type: 'slider', variant: 'notched', label: 'Benachrichtigungen', value: 1, min: 0, max: 5, step: 1 },
          { type: 'slider', variant: 'notched', label: 'Quality', value: 9, min: 0, max: 24, step: 1, unit: '/24' },
          { type: 'slider', variant: 'notched', label: 'Offset', value: -12, min: -12, max: 12, step: 1, unit: 'px' }],
        live: [
          { type: 'slider', variant: 'notched', id: 'q', label: 'Quality', value: 9, min: 0, max: 24, step: 1, unit: '/24' },
          { type: 'slider', variant: 'notched', id: 'off', label: 'Offset', value: -12, min: -12, max: 12, step: 1, unit: 'px' }],
      },
      transition: {
        variants: [
          { type: 'transition', label: 'Hover → pressed (secondary button)', title: 'Paramètres de transition et de ressort', value: { type: 'easing', duration: .3, ease: [.33, 0, 0, 1] } },
          { type: 'transition', label: 'J', value: { type: 'spring', visualDuration: .5, bounce: .35 } },
          { type: 'transition', label: 'Benachrichtigungseinstellungen', value: { type: 'spring', stiffness: 1284, damping: 1, mass: 12.5 } }],
        live: [
          { type: 'transition', id: 'enter', label: 'Hover → pressed (secondary button)', title: 'Paramètres de transition et de ressort', value: { type: 'easing', duration: .3, ease: [.33, 0, 0, 1] } },
          { type: 'transition', id: 'hover', label: 'J', value: { type: 'spring', visualDuration: .5, bounce: .35 } }],
      },
      gradient: {
        variants: [
          { type: 'gradient', label: 'Sunset over the Mediterranean', title: 'Paramètres du dégradé d’arrière-plan', value: { shape: 'linear', angle: 180, stops: stops(4) } },
          { type: 'gradient', label: 'Glow', trigger: 'icon', value: { shape: 'radial', angle: 0, stops: stops(2) } }],
        live: [{ type: 'gradient', id: 'g', label: 'Sunset over the Mediterranean', title: 'Paramètres du dégradé d’arrière-plan', value: { shape: 'linear', angle: 180, stops: stops(4) } }],
      },
    },
    empty: {
      'a-segment': { variants: [{ type: 'segmented', options: [] }, { type: 'segmented', options: [{ value: 'a', icon: 'grid' }, { value: 'b', icon: 'frame' }] }] },
      segmented: {
        variants: [{ type: 'segmented', options: [] }, { type: 'segmented', options: [{ value: 'a', icon: 'grid' }, { value: 'b', icon: 'frame' }, { value: 'c', icon: 'text' }] }, { type: 'segmented', options: [], disabled: true }],
        live: [{ type: 'segmented', id: 'range', options: [] }, { type: 'segmented', id: 'icons', options: [{ value: 'a', icon: 'grid' }, { value: 'b', icon: 'frame' }] }],
      },
      switch: { variants: [{ type: 'switch', value: true }, { type: 'switch', label: '' }, { type: 'switch', label: '', disabled: true }], live: [{ type: 'switch', id: 'snap' }] },
      anchor: {
        variants: [{ type: 'anchor' }, { type: 'anchor' }, { type: 'anchor', disabled: true }, { type: 'anchor', display: 'panel' }, { type: 'anchor', display: 'panel', trigger: 'pill' }],
        live: [{ type: 'anchor', id: 'align' }, { type: 'separator' }, { type: 'anchor', id: 'origin', display: 'panel' }, { type: 'anchor', id: 'pin', display: 'panel', trigger: 'pill' }],
      },
      'slider-knob': {
        variants: [{ type: 'slider', variant: 'knob', value: 0, min: 0, max: 0 }, { type: 'slider', variant: 'knob' }, { type: 'slider', variant: 'knob', label: '', unit: '' }, { type: 'slider', variant: 'knob', showValue: false }],
        live: [{ type: 'slider', variant: 'knob', id: 'z', value: 0, min: 0, max: 0 }, { type: 'slider', variant: 'knob', id: 'd' }],
      },
      'slider-notched': {
        variants: [{ type: 'slider', variant: 'notched', value: 0, min: 0, max: 0, step: 1 }, { type: 'slider', variant: 'notched', label: '', min: 0, max: 4, step: 1 }, { type: 'slider', variant: 'notched', min: -4, max: 4, step: 1 }],
        live: [{ type: 'slider', variant: 'notched', id: 'z', value: 0, min: 0, max: 0, step: 1 }],
      },
      transition: {
        variants: [{ type: 'transition', label: '' }, { type: 'transition', label: '', value: { type: 'spring' } }, { type: 'transition', label: '', value: { type: 'spring', stiffness: 0, damping: 0, mass: 0 } }],
        live: [{ type: 'transition', id: 'enter', label: '' }],
      },
      gradient: {
        variants: [{ type: 'gradient', label: '', value: { shape: 'linear', angle: 0, stops: [] } }, { type: 'gradient', label: '', trigger: 'icon' }],
        live: [{ type: 'gradient', id: 'g', label: '', value: { shape: 'linear', angle: 0, stops: [] } }],
      },
    },
    one: {
      'a-segment': { variants: [{ type: 'segmented', options: ['All'], value: 'All' }, { type: 'segmented', options: [{ value: 'a', icon: 'grid', label: 'Grid' }], value: 'a' }] },
      segmented: {
        variants: [{ type: 'segmented', options: ['All'], value: 'All' }, { type: 'segmented', options: [{ value: 'a', icon: 'grid', label: 'Grid' }], value: 'a' }, { type: 'segmented', options: ['1'], value: '1', disabled: true }],
        live: [{ type: 'segmented', id: 'range', options: ['All'], value: 'All' }, { type: 'segmented', id: 'n', options: ['1'], value: '1' }],
      },
      switch: { variants: [{ type: 'switch', label: 'J', value: true }, { type: 'switch', label: 'J', value: false }, { type: 'switch', label: 'J', disabled: true }], live: [{ type: 'switch', id: 'j', label: 'J', value: true }] },
      'slider-knob': {
        variants: [{ type: 'slider', variant: 'knob', label: 'One', value: 1, min: 0, max: 1, step: 1 }, { type: 'slider', variant: 'knob', label: 'Mix', value: 1, min: 1, max: 2, step: 1, unit: '%' }, { type: 'slider', variant: 'knob', label: 'J', value: 1, min: 1, max: 1, step: 1 }, { type: 'slider', variant: 'knob', value: 1, min: 0, max: 1, showValue: false }],
        live: [{ type: 'slider', variant: 'knob', id: 'one', label: 'One', value: 1, min: 0, max: 1, step: 1 }, { type: 'slider', variant: 'knob', id: 'mix', label: 'Mix', value: 1, min: 1, max: 2, step: 1, unit: '%' }],
      },
      'slider-notched': {
        variants: [{ type: 'slider', variant: 'notched', label: 'One', value: 1, min: 0, max: 1, step: 1 }, { type: 'slider', variant: 'notched', label: 'J', value: 1, min: 1, max: 2, step: 1 }, { type: 'slider', variant: 'notched', label: 'Offset', value: 1, min: -1, max: 1, step: 1 }],
        live: [{ type: 'slider', variant: 'notched', id: 'one', label: 'One', value: 1, min: 0, max: 1, step: 1 }],
      },
      transition: {
        variants: [{ type: 'transition', label: 'J', value: { type: 'easing', duration: 1, ease: [1, 1, 1, 1] } }, { type: 'transition', label: 'J', value: { type: 'spring', visualDuration: 1, bounce: 1 } }, { type: 'transition', label: 'J', value: { type: 'spring', stiffness: 1, damping: 1, mass: 1 } }],
        live: [{ type: 'transition', id: 'enter', label: 'J', value: { type: 'easing', duration: 1, ease: [1, 1, 1, 1] } }],
      },
      gradient: {
        variants: [{ type: 'gradient', label: 'J', value: { shape: 'linear', angle: 0, stops: [{ at: 0, color: '#3b82f6' }] } }, { type: 'gradient', label: 'J', trigger: 'icon', value: { shape: 'radial', angle: 0, stops: [{ at: 50, color: '#22c55e' }] } }],
        live: [{ type: 'gradient', id: 'g', label: 'J', value: { shape: 'linear', angle: 0, stops: [{ at: 0, color: '#3b82f6' }] } }],
      },
    },
    huge: {
      'a-segment': { variants: [{ type: 'segmented', options: months, value: 'December' }, { type: 'segmented', options: months.slice(0, 7).map((m, i) => ({ value: m, icon: ['grid', 'frame', 'text', 'image', 'shape', 'sticky', 'embed'][i], label: m })), value: 'July' }] },
      segmented: {
        variants: [{ type: 'segmented', options: months, value: 'September' }, { type: 'segmented', options: months.slice(0, 7).map((m, i) => ({ value: m, icon: ['grid', 'frame', 'text', 'image', 'shape', 'sticky', 'embed'][i], label: m })), value: 'July' }, { type: 'segmented', options: months, value: 'January', disabled: true }],
        live: [{ type: 'segmented', id: 'month', options: months, value: 'September' }, { type: 'segmented', id: 'days', options: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], value: 'Sun' }],
      },
      switch: { variants: [{ type: 'switch', label: 'Show members of all 1,284 workspaces in the sidebar', value: true }, { type: 'switch', label: 'Show members of all 1,284 workspaces in the sidebar', value: false }, { type: 'switch', label: 'Show members of all 1,284 workspaces in the sidebar', disabled: true }],
        live: [{ type: 'switch', id: 'all', label: 'Show members of all 1,284 workspaces in the sidebar', value: true }] },
      'slider-knob': {
        variants: [{ type: 'slider', variant: 'knob', label: 'Offset', value: -99999.5, min: -100000, max: 100000, step: .01, unit: 'px' }, { type: 'slider', variant: 'knob', label: 'Members', value: 1284, min: 0, max: 1000000, step: 1 }, { type: 'slider', variant: 'knob', label: 'Voices', value: 128, min: 1, max: 128, step: 1 }, { type: 'slider', variant: 'knob', value: 1e6, min: 0, max: 1e6, showValue: false }],
        live: [{ type: 'slider', variant: 'knob', id: 'off', label: 'Offset', value: -99999.5, min: -100000, max: 100000, step: .01, unit: 'px' }, { type: 'separator' }, { type: 'slider', variant: 'knob', id: 'mem', label: 'Members', value: 1284, min: 0, max: 1000000, step: 1 }],
      },
      'slider-notched': {
        variants: [{ type: 'slider', variant: 'notched', label: 'Stars', value: 24, min: 0, max: 24, step: 1 }, { type: 'slider', variant: 'notched', label: 'Quality', value: 1284, min: 0, max: 100000, step: 1 }, { type: 'slider', variant: 'notched', label: 'Offset', value: -12, min: -12, max: 12, step: 1 }],
        live: [{ type: 'slider', variant: 'notched', id: 'stars', label: 'Stars', value: 24, min: 0, max: 24, step: 1 }],
      },
      gradient: {
        variants: [{ type: 'gradient', label: 'Spectrum', value: { shape: 'linear', angle: 90, stops: stops(16) } }, { type: 'gradient', label: 'Glow', trigger: 'icon', value: { shape: 'radial', angle: 0, stops: stops(16) } }],
        live: [{ type: 'gradient', id: 'g', label: 'Spectrum', value: { shape: 'linear', angle: 90, stops: stops(16) } }],
      },
    },
  }[data];
  if (!SETS) return;
  for (const e of CATALOG.entries) {
    const s = SETS[e.id]; if (!s) continue;
    if (s.variants && e.variants) e.variants = e.variants.map((_, i) => s.variants[Math.min(i, s.variants.length - 1)]);
    if (s.live) e.live = s.live;
    e.name += ` · ${data}`;
  }
})();
