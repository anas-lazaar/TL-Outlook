# Five living sections

Five animated sections for five invented brands. No build step: serve this folder and open `index.html`.

| Section | Type | How it works |
| --- | --- | --- |
| Midnatt | Hero | One fragment shader draws the landscape. The slider moves the clock from 18:08 to 10:42 |
| Varal | Hero | Verlet cloth in three.js. The headline is printed on the sheet. Drag it, unpeg it, dye it |
| Pell Three | Feature | Procedural watch in three.js. Scroll opens it. Gear ratios are correct and the hands show local time |
| Bunch | Pricing | Canvas 2D. One stem on the slider is one flower. Twelve months, twelve palettes |
| Blob | Footer | Soft-body letters with a WebGL jelly shader. Whatever you type drops in |

`js/stage.js` runs one clock for every scene and stops the ones that are off screen. All sections honour `prefers-reduced-motion`.

Fonts are under the SIL Open Font License (`fonts/OFL.txt`). three.js is MIT (`vendor/three-LICENSE.txt`).
