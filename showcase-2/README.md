# Five sections

Five website sections for five invented brands, each in its own folder, and one page that holds them all.

| Folder | What it is |
| --- | --- |
| `1-halfday` | A bakery that turns into a bar. The same blocks throw two different words. |
| `2-nudge` | A software page that is also a chain reaction. |
| `3-headcount` | 5,000 people who walk to their answer. |
| `4-slip` | A pottery wheel that measures your pot and names it. |
| `5-one-more` | A footer picture that never ends. |

    npx serve showcase-2

`index.html` loads each section when it comes near and runs all five on one clock. When a section is two screens away it gives its graphics memory back, and it remembers where it was. Each folder also runs alone, so each keeps its own copy of three.js. The joined page loads only one.

    node tools/check.mjs                 tests the joined page (needs Playwright, about three minutes)
    node tools/check.mjs load phone      or only some parts

Every brand, person, price and number here is invented.
