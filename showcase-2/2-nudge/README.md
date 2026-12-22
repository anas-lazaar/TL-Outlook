# Nudge

A hero for an invented office tool. It looks like an ordinary software page. Press the button and the page itself becomes a chain reaction, ten links long, until three jobs are done. **Put it back** plays it all in reverse.

## Run it

Any static server will do. There is no build step.

    npx serve showcase-2/2-nudge

## Use it in a page

```js
import { mount } from './nudge.js';
const section = mount(element);       // { resize(), frame(time, dt), api }
section.frame(time, dt);              // call once per frame, from the page's own clock
```

Load `nudge.css` too. All the words are in `copy.js`.

## How it works

`layout.js` says where every part sits, once for wide screens and once for phones. `tools/record.mjs` simulates the chain at 120 steps a second. Each link is fired by a contact, and matter-js moves the marbles and the falling stick. The result is saved in `run-wide.js` and `run-tall.js`, and the page plays that recording, so it ends the same way on every computer. Only the loose marbles at the end are live.

## Tools

    node tools/check.mjs                         tests the page (needs Playwright)
    node tools/measure.mjs                       measures the letters again, after a change of text, size or font
    node tools/record.mjs path/to/node_modules   simulates the chain again (needs matter-js)

## Licences

- Geist, SIL Open Font License: `fonts/LICENSE`
