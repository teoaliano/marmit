/* importing marmit/element/register defines <marmit-bar> as a side effect, with every control and icon registered
   (HTML configs can't import controls). With a bundler, import marmit/element and register only what you use. */
import { defineIslandElement } from './index';
import { useAll } from '../core/full';
useAll();
defineIslandElement();
export * from './index';
