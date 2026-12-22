import { scene, $ } from './stage.js';
import { train } from './train.js';
import { cloth } from './cloth.js';
import { watch } from './watch.js';
import { bouquet } from './bouquet.js';
import { jelly } from './jelly.js';
window.__s = { train: scene($('#train'), train), cloth: scene($('#cloth'), cloth), watch: scene($('#watch'), watch), bouquet: scene($('#bouquet'), bouquet), jelly: scene($('#jelly'), jelly) };
