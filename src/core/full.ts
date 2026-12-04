/* Everything registered: every control and every built-in icon by name. For builds with no bundler to pick and
   choose (the <script> build, the web component's register entry); apps with a bundler register only what they use. */
import * as C from './controls';
import * as icons from './icons';
import { detach } from './detach';
import { use, useIcons } from './registry';

export const allControls = [C.pill, C.segmented, C.toggleSwitch, C.slider, C.stepper, C.swatches, C.thumbs, C.field, C.status, C.avatars, C.progress,
  C.menu, C.select, C.grid, C.command, C.panel, C.color, C.fields, C.anchor, C.pad, C.transition, C.gradient, C.knobs];
/** registers every control, detachable panels, and every built-in icon by name */
export function useAll() { use(allControls, detach); useIcons({ ...icons }); }
