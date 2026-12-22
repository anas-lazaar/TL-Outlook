# Slip

A booking section for a pottery studio. Shape wet clay on a wheel with one finger. The page measures the pot, names it, and offers the class that teaches it. Then glaze it and fire it.

## Run it

Any static server will do. There is no build step.

    npx serve showcase-2/4-slip

## Use it in a page

```js
import { mount } from './slip.js';
const section = mount(element);       // { resize(), frame(time, dt), api }
section.frame(time, dt);              // call once per frame, from the page's own clock
```

Load `slip.css` too. All the words, classes and prices are in `copy.js`.

## How it works

- `clay.js` is the pot: 160 rows from the wheel to the rim. Each row knows its radius, its length and how much clay it owns. Thickness is whatever that clay can cover, so the pot always weighs 500 g. Under 3 mm the wall falls: 64 strips of clay fold over the part that still stands.
- Capacity is the true volume inside, up to the rim. Firing shrinks the pot 12% in every direction, so a 540 ml mug holds about 370 ml after the kiln.
- `NAMES` in `clay.js` is the one table that names a pot. The first line that fits wins, and a pot keeps its name until its shape clearly changes.
- Glaze is a thickness map on the wall. It runs down, collects in the grooves and stops above the foot. Its colour depends on its thickness.
- `scene.js` draws it all with three.js and one big window on the left.

Keys: up and down choose a height, left and right push in or pull out, Shift with up and down raises or lowers, Space opens the middle or pours glaze.

With reduced motion, or without WebGL, the section opens on a finished mug.

## Tools

    node tools/check.mjs                 tests the page (needs Playwright)
    node tools/check.mjs pots numbers    or only some parts

## Licences

- three.js, MIT: `vendor/three/LICENSE`
- Unbounded, SIL Open Font License: `fonts/LICENSE`
