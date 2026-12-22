// Every word on the page lives here.
const n = (v) => v.toLocaleString('en-GB');
export const COPY = {
  heading: (N) => `Ask ${n(N)} people.`, sub: 'Pick a question. They’ll walk to their answer.', cta: 'Run a survey',
  ctaSaid: 'Headcount is made up, so there is no survey to run. Ask these people instead.',
  small: (N) => `Sample data. These ${n(N)} people are made up, and so is Headcount.`,
  questions: { bed: 'When did you go to bed?', work: 'How do you get to work?', home: 'How many live in your home?', door: 'Do you know your neighbour’s name?' },
  short: { bed: 'Bed', work: 'Work', home: 'Home', door: 'Neighbour' },
  answers: { work: ['Walk', 'Cycle', 'Bus', 'Car'], home: ['Alone', '2', '3', '4', '5 or more'], door: ['Yes', 'Not yet'] },
  found: {
    bed: (v, g, clock) => `${n(v)} people went to bed between ${clock(g)} and ${clock(g + 1)}.`,
    work: (v, g) => `${n(v)} people ${['walk', 'cycle', 'take the bus', 'drive'][g]} to work.`,
    home: (v, g) => `${n(v)} people ${['live alone', 'live in a home of two', 'live in a home of three', 'live in a home of four', 'live in a home of five or more'][g]}.`,
    door: (v, g) => (g ? `${n(v)} people don’t know their neighbour’s name yet.` : `${n(v)} people know their neighbour’s name.`),
  },
  walking: 'They’re on their way.', you: 'And you?',
  joined: (v) => `That’s you in the yellow coat. You and ${n(v)} others.`, quiet: 'That’s you in the yellow coat. It’s quiet over there.', going: 'Off you go.',
  total: (v, mine) => (mine ? `${n(v)} answers, with yours.` : `${n(v)} answers.`),
  keep: 'Keep these colours', back: 'Old jackets back', jackets: { bed: 'Jackets show bedtime', work: 'Jackets show the way to work', home: 'Jackets show the size of the home', door: 'Jackets show who knows the neighbour' }, early: 'early', late: 'late',
  follow: 'Follow someone', another: 'Someone else', up: 'Back to the ceiling', hint: 'Or press on anyone.', me: 'You',
  person: (p) => `Cycles to work.`,
};
COPY.person = (p) => `${p.name}, ${p.age}. ${['Walks', 'Cycles', 'Takes the bus', 'Drives'][p.work]} to work. In bed by ${p.by}. ${p.size === 1 ? 'Lives alone' : `Lives with ${['', 'one other', 'two others', 'three others', 'four others', 'five others'][p.size - 1]}`}. ${p.knows ? 'Knows the neighbour’s name' : 'Doesn’t know the neighbour’s name yet'}.`;
