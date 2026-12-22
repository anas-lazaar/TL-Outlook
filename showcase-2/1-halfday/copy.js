// Every word on the page lives here.

export const clockLabel = (t) => { const m = Math.round(t * 12) * 5; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export const partOfDay = (t) => { const r = Math.round(t * 12) / 12; return r < 16 ? 'day' : r < 17 ? 'between' : 'night'; };

export const COPY = {
  sub: 'Halfday is a bakery until 4 and a bar from 5.',
  legend: 'Try your own two words',
  uneven: 'Both words need the same number of letters.',
  empty: 'Type a word in both boxes.',
  carved: (a, b) => `One set of blocks. ${a} from the left, ${b} from the right.`,
  hint: (part) => (part === 'night' ? 'Drag the lamp' : 'Drag the sun'),
  act: { day: 'See today’s bread', night: 'Book a table' },
  aria: { day: 'The bakery is open.', between: 'Closed for an hour.', night: 'The bar is open.' },
  booked: (at) => `${at} is yours. Well, it would be. Halfday is invented.`,
  slip: {
    day: '<h2>Today’s bread</h2><ul><li>Rye loaf <span>until noon</span></li><li>Seeded bun <span>until 2</span></li><li>Baguette <span>until it’s gone</span></li></ul><p class="hd-slip-say">A sample menu.</p><button type="button">Close</button>',
    night: '<h2>Tonight, for two</h2><div class="hd-times"><button type="button" data-at="18:00">18:00</button><button type="button" data-at="19:30">19:30</button><button type="button" data-at="21:00">21:00</button></div><p class="hd-slip-say" aria-live="polite">Pick a time.</p><button type="button">Close</button>',
  },
  markup: `
<div class="hd-stage">
  <canvas aria-hidden="true"></canvas>
  <button class="hd-light" type="button" role="slider" aria-label="Time of day" aria-orientation="horizontal" aria-valuemin="6" aria-valuemax="24" aria-valuenow="6"><span class="hd-time"></span></button>
</div>
<div class="hd-bar">
  <div class="hd-words">
    <h1>Bread by day. Drinks by night.</h1>
    <p class="hd-line" role="status"></p>
  </div>
  <form autocomplete="off" novalidate aria-labelledby="hd-legend">
    <p class="hd-legend" id="hd-legend" role="status"></p>
    <div class="hd-fields">
      <input id="hd-day" aria-label="Day word, one to six letters" maxlength="6" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="next">
      <input id="hd-night" aria-label="Night word, same number of letters" maxlength="6" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go">
      <button class="hd-carve" type="submit">Carve them</button>
    </div>
  </form>
  <div class="hd-end">
    <button class="hd-act" type="button" aria-expanded="false" aria-controls="hd-slip"></button>
    <p class="hd-closed" hidden>Closed for an hour. We’re moving the light.</p>
    <p class="hd-small">Halfday is an invented brand.</p>
  </div>
</div>
<div class="hd-slip" id="hd-slip" role="group" hidden></div>`,
};
