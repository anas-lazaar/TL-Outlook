# One More

A footer for a bedtime story app. The picture falls for ever: a house by the sea, a book, an island, a lighthouse, a cup of tea, a boat, a cat, a postcard, and on the postcard the same house by the sea. One sentence runs along with it and never ends.

## Run it

Any static server will do. There is no build step.

    npx serve showcase-2/5-one-more

## Use it in a page

```js
import { mount } from './one-more.js';
const section = mount(element);       // { resize(), frame(time, dt), api }
section.frame(time, dt);              // call once per frame, from the page's own clock
```

Load `one-more.css` too. All the words are in `copy.js`.

## How it works

- `camera.js` is one number. It is the logarithm of how far you have fallen, so adding to it at a steady rate gives a steady zoom. Every world has one opening, and there is one point that all six openings contain. The camera is fixed on that point, so there is no turn and no change of speed at a border.
- `worlds.js` draws the six worlds, each in its own space of about 1,600 by 1,000. A world has a back, an opening, and a front that lies over the next world: the window bars, the stream of tea, the cat's paws.
- `view.js` starts at the outermost world you can still see and draws inwards until a world is smaller than a pixel. Nothing fades. Lines and details too thin to see are left out.
- `pen.js` is the paper: five inks, shapes cut once with uneven edges, and a grain that stays still while the picture grows.
- All small movements repeat after 15 seconds. A round takes 30 seconds, so it ends on exactly the picture it began with.

Hold to fall faster, drag right to go back out. Keys: right and left, and Space to fall. Click the cat.

With reduced motion there are six still pictures in a row with the sentence under them. A browser without canvas gets the same six as image files.

## Tools

    node tools/check.mjs                 tests the page (needs Playwright)
    node tools/check.mjs round hands     or only some parts

## Licence

- Literata, SIL Open Font License: `fonts/LICENSE`
