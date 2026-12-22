// Every word on the page.
const LINE = ['in the house by the sea, a girl opens a book,', 'in the book there is an island,', 'on the island a keeper pours his tea,', 'in the tea there floats a boat,', 'on the boat a cat writes a card,', 'on the card is a house by the sea,'];
const NUMBER = { 2: 'twice', 3: 'three times' };
export const COPY = {
  heading: ['This is the bottom of the page.', 'It keeps going.'], sub: 'One More tells bedtime stories for children who always want one more.',
  // The sentence that never stops. n counts worlds, from the first one on.
  clause: (n) => n === 0 ? 'In' + LINE[0].slice(2) : 'and ' + LINE[((n % 6) + 6) % 6],
  hear: 'Hear tonight’s story', stop: 'Stop the story', noVoice: 'This browser has no voice. You’ll have to read it aloud.',
  hour: (d) => { const h = d.getHours(), t = `${String(h).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; return h >= 19 || h < 5 ? `It’s ${t}. One more, then sleep.` : `It’s ${t}. A bit early, but all right.`; },
  rounds: (n) => n >= 7 ? 'Even the cat is asleep.' : n === 6 ? 'That’s six. The cat is yawning.' : n === 5 ? 'That’s five. Nobody is asleep.' : n === 4 ? 'That’s four. Who is putting whom to bed?' : `You’ve been round ${NUMBER[n]}.`,
  hint: 'Hold to fall faster. Drag to go back.', links: ['Stories', 'Voices', 'For parents'], top: 'Back to the top', nowhere: 'That page isn’t written yet.', nav: 'Footer',
  small: 'One More is an invented app. The cat has no name yet.', cat: 'The cat', picture: 'A picture book that never ends. Right arrow goes in, left arrow goes back out. Hold Space to fall faster.', six: ['A house by the sea at night, with one lit window.', 'An island with a lighthouse, printed in a book.', 'A lighthouse keeper pouring tea in a round room.', 'A tiny boat on a calm sea of tea.', 'A cat on the deck of the boat, writing a postcard.', 'The postcard. The picture on it is the house by the sea.'],
};
