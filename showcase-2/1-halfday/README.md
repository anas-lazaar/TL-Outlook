# Halfday

A hero section for an invented bakery that turns into a bar. Five hanging blocks cast one word by day and another by night. Drag the light, or type two words and have the blocks carved again.

## Run it

Any static server will do. There is no build step.

    npx serve showcase-2/1-halfday

Add `?hour=20.5` to see another time of day.

## Use it in a page

```js
import { mount } from './halfday.js';
const section = mount(element);       // { resize(), frame(time, dt), api }
section.frame(time, dt);              // call once per frame, from the page's own clock
```

Load `halfday.css` too. All the words are in `copy.js`.

## How it works

The sun shifts a shadow to the right in step with height. The lamp shifts it to the left by the same amount. A block that keeps only the material both letters allow therefore casts one letter under each light. `carve.js` cuts that shape straight from the letter outlines, so the edges are exact. It then takes big random bites out of each block, so you cannot read the letters off its sides. It keeps a bite only if both shadows stay whole.

## Tools

These need Playwright and, for filming, ffmpeg.

    node tools/check.mjs                         every check, or name groups: mouse,keys,phone
    node tools/film.mjs wide out.mp4 4           1920x1080, 60 frames a second
    node tools/film.mjs tall out.mp4 4           1080x1350

Run `tools/bake-glyphs.py` if the font changes. Run `tools/bake-first-bites.mjs` if the opening words or the carving rules change.

## Licences

- three.js, MIT: `vendor/three/LICENSE`
- Archivo, SIL Open Font License: `fonts/LICENSE`
