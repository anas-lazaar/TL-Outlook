// The sample town. Every person is one record: name, age, bedtime, way to work, home, neighbour.
// Seeded, so everyone meets the same people. Two patterns are planted: people who cycle go to bed
// earlier, and the more people in a home, the more likely they know the neighbour's name.
export function seeded(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const NAMES = 'Rosa Amir Ingrid Kofi Mei Tomasz Leila Jonas Priya Mateo Aisha Henrik Yuki Olivia Samuel Fatima Luca Nadia Emeka Clara Hassan Freya Diego Anh Marta Idris Sofia Pavel Zainab Oscar Ines Rahul Hana Peter Layla Marco Nneka Eva Kenji Teresa Yusuf Greta Carlos Mina Anton Salma Ravi Lucia Bjorn Amina Hugo Thandi Irina Paulo Noor Felix Chiara Omar Astrid Wei Joana Tariq Lena Ivan Sana Miguel Elif Karin Daniel Abena Mira Stefan Lan Alma Ahmed Vera Jamal Nora Simon Pilar Dev Emma Chidi Sara Matti Rania Arthur Bea Farid Maja Tuan Ana Kwame Ida Nikolai Yara Louis Suki Moses Petra Ali Linnea Rui Dalia George Noemi Arjun Ruth Emil Chi Safiya Jan Lola Viktor Asha Tom Meera Otto Zofia Bilal Iris Pedro Naomi Lars Hiba Max Gloria Sven Aya Javier Milena Kemal Edith Tariku Julia Ola Farah Ben Olga Isaac Lin Martha Adil'.split(' ');

export const BINS = 12, FIRST = 20 * 60 + 30;        // bedtime columns: half hours from 20:30 to 02:30
export const HOMES = 5;                               // 1, 2, 3, 4, 5 or more

export function makeTown(N) {
  const r = seeded(5000), pick = (w) => { let t = r() * w.reduce((a, b) => a + b, 0), i = 0; while ((t -= w[i]) > 0 && i < w.length - 1) i++; return i; }, normal = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.28318 * r());
  const t = { N, name: new Array(N + 1), age: new Uint8Array(N + 1), work: new Int8Array(N + 1).fill(-1), bed: new Int16Array(N + 1).fill(-1), size: new Uint8Array(N + 1), knows: new Int8Array(N + 1).fill(-1), house: new Int32Array(N + 1).fill(-1), houses: [] };
  for (let i = 0; i < N;) {
    let s = 1 + pick([.40, .29, .135, .115, .04, .02]); s = Math.min(s, N - i); const base = 20 + Math.floor(r() * r() * 44 + r() * 9), members = [];
    for (let k = 0; k < s; k++, i++) {
      members.push(i); t.name[i] = NAMES[Math.floor(r() * NAMES.length)]; t.age[i] = Math.max(18, Math.min(73, Math.round(k === 0 ? base : k === 1 ? base + normal() * 4 : s > 2 ? 18 + r() * 14 : base + normal() * 9)));
      t.size[i] = s; t.house[i] = t.houses.length;
      const old = t.age[i] > 60; t.work[i] = pick(old ? [.27, .16, .29, .28] : [.20, .27, .22, .31]);                // walk, bike, bus, car
      let m; do m = Math.round((23 * 60 + 22 + (t.work[i] === 1 ? -44 : 0) + (old ? -30 : 0) + normal() * 66) / 5) * 5; while (m < FIRST || m >= FIRST + BINS * 30); t.bed[i] = m;
      t.knows[i] = r() < [0, .42, .58, .68, .75, .8, .83][s] ? 0 : 1;                                                 // 0 knows, 1 does not
    }
    t.houses.push(members);
  }
  return t;
}

// Which group a person belongs to, for each question.
export const groupOf = { bed: (t, i) => Math.floor((t.bed[i] - FIRST) / 30), work: (t, i) => t.work[i], home: (t, i) => Math.min(t.size[i], HOMES) - 1, door: (t, i) => t.knows[i] };
export const GROUPS = { bed: BINS, work: 4, home: HOMES, door: 2 };
export function count(t, q) { const c = new Array(GROUPS[q]).fill(0); for (let i = 0; i < t.N; i++) c[groupOf[q](t, i)]++; return c; }
export const clock = (m) => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
