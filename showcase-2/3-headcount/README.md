# Headcount

A data section with no charts. 5,000 tiny people stand in a sports hall. Ask them a question and they jog to their answer. Then you answer, and walk in wearing a yellow coat.

## Run it

Any static server will do. There is no build step.

    npx serve showcase-2/3-headcount

## Use it in a page

```js
import { mount } from './headcount.js';
const section = mount(element);       // { resize(), frame(time, dt), api }
section.frame(time, dt);              // call once per frame, from the page's own clock
```

Load `headcount.css` too. All the words are in `copy.js`.

## How it works

- `people.js` makes the town: one record per person, from a fixed seed. All data is made up. Two patterns are planted: people who cycle go to bed earlier, and people in bigger homes are more likely to know their neighbour's name.
- `shapes.js` turns the counts into places on the floor. There is one place per person, so a picture's area is its number.
- `crowd.js` moves people in fixed steps: a target, a top speed and a push away from close neighbours.
- `figure.js` and `scene.js` draw them with three.js. The crowd is one draw call, its shadows are another, and people near the camera get a more detailed body.

Phones get 2,000 people, and the page says 2,000 everywhere.

## Tools

    node tools/check.mjs                 tests the page (needs Playwright)
    node tools/check.mjs wide hands      or only some parts

## Licences

- three.js, MIT: `vendor/three/LICENSE`
- Overpass, SIL Open Font License: `fonts/LICENSE`
