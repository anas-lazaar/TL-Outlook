/* Finds a real gap for every meeting of one day, and a way to get there that touches nothing.
   A week is a list of { id, colour, day 0–4, at (half hours after 9:00), size (half hours), kind }.
   Rules: lunch is at 13:00. A day has one Stand-up, at 9:00. Nothing else sits on the lunch hour.
   A meeting that cannot get past the others leaves by the top or bottom edge and comes back in on another day. */
(() => {
  const DAYS = 5, END = 18, NOON = 8, COL = 258, HALF = 50.5;            /* COL and HALF: distances on screen, for timing */
  const hits = (a, n, b, m) => a < b + m && b < a + n;
  const free = (week, me, day, at) => !week.some(m => m.id !== me.id && m.day === day && hits(at, me.size, m.at, m.size));

  function slots(week, me, shut) {
    const list = [];
    for (let day = 0; day < DAYS; day++) for (let at = 0; at + me.size <= END; at++) {
      if (day === shut || !free(week, me, day, at)) continue;
      if (me.kind === 'lunch' ? at !== NOON : hits(at, me.size, NOON, 2)) continue;
      if (me.kind === 'stand-up' && (at !== 0 || week.some(m => m.id !== me.id && m.day === day && m.kind === 'stand-up'))) continue;
      list.push({ day, at });
    }
    return list;
  }
  const top = me => -me.size - 2, out = (me, at) => at >= END || at <= top(me);          /* just outside the edges */
  const span = (me, a, b) => Math.abs(b.day - a.day) * (out(me, a.at) ? 50 : COL) + Math.abs(b.at - a.at) * HALF;
  /* cost of a place: matching neighbours are worst, then loose fits, then distance */
  function cost(week, me, day, at, shut) {
    let c = 0, above = at === 0 || at === NOON + 2, below = at + me.size === END || at + me.size === NOON;
    for (const m of week) {
      if (m.id === me.id || m.day === shut) continue;
      const same = m.colour === me.colour && me.kind !== 'stand-up';
      if (m.day === day) {
        if (m.at + m.size === at) { above = true; if (same) c += 150; }
        if (m.at === at + me.size) { below = true; if (same) c += 150; }
      } else if (Math.abs(m.day - day) === 1 && same && hits(m.at, m.size, at, me.size)) c += 150;
    }
    return c + (above ? 0 : 2) + (below ? 0 : 2) + Math.abs(day - me.day) * 1.2 + Math.abs(at - me.at) * .2;
  }
  /* every place me can slide to, with the shortest way there and few turns */
  function ways(week, me) {
    const H = END - top(me) + 1, key = (d, a, k) => (d * H + a - top(me)) * 3 + k, open = [], best = [], found = new Map();
    const others = week.filter(m => m.id !== me.id), blocked = new Uint8Array(DAYS * H);
    for (const m of others) for (let a = Math.max(top(me), m.at - me.size + 1); a < m.at + m.size; a++) blocked[m.day * H + a - top(me)] = 1;
    const push = n => { let i = open.length; open.push(n); while (i > 0) { const j = (i - 1) >> 1; if (open[j].c <= n.c) break; open[i] = open[j]; i = j; } open[i] = n; };
    const pull = () => { const first = open[0], n = open.pop(); if (open.length) { let i = 0; for (;;) { let j = 2 * i + 1; if (j >= open.length) break; if (j + 1 < open.length && open[j + 1].c < open[j].c) j++; if (open[j].c >= n.c) break; open[i] = open[j]; i = j; } open[i] = n; } return first; };
    push({ day: me.day, at: me.at, k: 0, c: 0, from: null });
    while (open.length) {
      const n = pull(), id = key(n.day, n.at, n.k);
      if (best[id]) continue; best[id] = 1;
      if (!found.has(n.day * 100 + n.at)) found.set(n.day * 100 + n.at, n);
      for (const [d, a, k] of [[1, 0, 1], [-1, 0, 1], [0, 1, 2], [0, -1, 2]]) {
        const day = n.day + d, at = n.at + a;
        if (day < 0 || day >= DAYS || at < top(me) || at > END || blocked[day * H + at - top(me)]) continue;
        if (k === 1 && !out(me, at) && (at < 0 || at + me.size > END)) continue;
        push({ day, at, k, c: n.c + span(me, n, { day, at }) + (n.k && n.k !== k ? 160 : 0) + (out(me, at) ? 260 : 0), from: n });
      }
    }
    return found;
  }
  const corners = n => { const path = []; for (; n; n = n.from) path.unshift({ day: n.day, at: n.at }); return path.filter((p, i) => !i || i === path.length - 1 || (path[i - 1].day === p.day) !== (path[i + 1].day === p.day)); };
  const length = (me, path) => path.slice(1).reduce((s, p, i) => s + span(me, path[i], p), 0);

  /* one after another they take a place they can reach; the best few beginnings are kept at each step */
  function* search(week, day, width) {
    let beam = [{ week, left: week.filter(m => m.day === day), steps: [], cost: 0 }], best = null;
    while (beam.length) {
      const next = new Map();
      for (const b of beam) {
        yield;
        const end = b.cost + b.left.reduce((s, m) => s + (slots(b.week, m, day).length ? 900 : 0) + (m.kind === 'stand-up' ? 1 : 300 + m.size * 100), 0);
        if (!best || end < best.cost) best = { week: b.week, steps: b.steps, stay: b.left.map(m => m.id), cost: end };
        for (const me of b.left) {
          const found = ways(b.week, me);
          for (const s of slots(b.week, me, day)) {
            const n = found.get(s.day * 100 + s.at); if (!n) continue;
            const c = b.cost + cost(b.week, me, s.day, s.at, day) + n.c / 160, w = b.week.map(m => m === me ? { ...m, ...s } : m), id = w.map(m => m.day * 20 + m.at).join();
            if (!next.has(id) || next.get(id).cost > c) next.set(id, { week: w, left: b.left.filter(m => m !== me), steps: [...b.steps, { me, n }], cost: c });
          }
        }
      }
      beam = [...next.values()].sort((a, b) => a.cost - b.cost).slice(0, width);
    }
    return { ...best, steps: best.steps.map(({ me, n }) => ({ me, path: corners(n) })) };
  }

  function place(move, time) {
    const p = Math.max(0, Math.min(1, (time - move.start) / move.ms)); let left = clock.ease(p) * move.length;
    if (p >= 1) return move.path[move.path.length - 1]; if (p <= 0) return move.path[0];
    for (let i = 1; i < move.path.length; i++) {
      const a = move.path[i - 1], b = move.path[i], l = span(move, a, b);
      if (left <= l) return { day: a.day + (b.day - a.day) * left / l, at: a.at + (b.at - a.at) * left / l }; left -= l;
    }
    return move.path[move.path.length - 1];
  }
  const touch = (a, na, b, nb) => a.at < END && b.at < END && a.at + na > -2 && b.at + nb > -2 && Math.abs(a.day - b.day) < .99 && a.at < b.at + nb - .1 && b.at < a.at + na - .1;   /* the gap may close, never more */

  /* they go one after another, each as early as it can without touching the one before */
  function schedule(steps, beat = 110, pace = 1) {
    const moves = [];
    for (const { me, path } of steps) {
      const l = length(me, path), move = { id: me.id, size: me.size, path, length: l, ms: Math.min(1250, Math.max(700, 560 + l * .75)) * pace };
      move.start = moves.length ? moves[moves.length - 1].start + beat : 0;
      const clash = () => { const last = Math.max(move.start + move.ms, ...moves.map(m => m.start + m.ms)); for (let t = 0; t <= last; t += 4) if (moves.some(m => touch(place(m, t), m.size, place(move, t), move.size))) return true; };
      while (clash()) move.start += 16;
      moves.push(move);
    }
    return { moves, ms: Math.max(0, ...moves.map(m => m.start + m.ms)) };
  }

  window.planner = {
    place,
    /* returns { week after, moves, ms, stay }. It is a generator, so the page can think in short slices between clicks. */
    * clear(week, day) {
      let found; for (const width of [60, 240]) { found = yield* search(week, day, width); if (found.cost < 140) break; }   /* look harder when something stays or two colours match */
      const { week: after, stay, steps } = found; return { week: after, stay, ...schedule(steps) };
    },
    /* the same, when the places and the order are already chosen */
    follow(week, goals, beat, pace) {
      let now = week; const steps = goals.map(g => { const me = now.find(m => m.id === g.id), path = corners(ways(now, me).get(g.day * 100 + g.at)); now = now.map(m => m === me ? { ...m, day: g.day, at: g.at } : m); return { me, path }; });
      return { week: now, stay: [], ...schedule(steps, beat, pace) };
    }
  };
})();
