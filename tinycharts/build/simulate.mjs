// Runs many cases through the statechart of a sheet, with times, odds and
// queues. The build puts simulator() in the page, so this file must not import.

// sim: {cases, every, time, odds, hands, init, source, knobs}. Times are in
// minutes: a number, or [least, most]. Returns run(sim) for other numbers.
export function simulator(m, mc, init, sim) {
  const known = new Set(m.states.map(s => s.id)), start = { at: mc.enter(m.initial), v: { ...init, ...sim.init } };
  const bad = text => { throw new Error(`SIM${text}`); };
  if (!sim.source) bad('.source: say where the numbers come from');
  if (!(sim.cases > 0 && sim.every > 0)) bad(': cases and every must be more than 0');
  for (const k of ['time', 'odds', 'hands']) for (const id of Object.keys(sim[k] || {})) if (!known.has(id)) bad(`.${k}: no state "${id}"`);
  for (const [id, odds] of Object.entries(sim.odds || {})) for (const e of Object.keys(odds)) {
    if (!mc.out.some(x => x.event === e && (x.from === id || mc.ancestors(id).includes(x.from)))) bad(`.odds: no event "${e}" at "${id}"`);
  }
  for (const k of sim.knobs || []) if (typeof k.of.split('.').reduce((o, p) => o?.[p], sim) !== 'number') bad(`.knobs: no number at ${k.of}`);

  // The statechart does not change between two runs, so its answers are kept.
  const seen = new Map();
  const moves = (at, v) => {
    const key = at + JSON.stringify(v);
    if (!seen.has(key)) seen.set(key, mc.moves(at, v).map(x => ({ at: x.at, v: x.vars, event: x.via })));
    return seen.get(key);
  };
  const dice = seed => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // An event with no odds gets an equal part of what the others leave.
  const pick = (list, odds = {}, u) => {
    const free = list.filter(x => !(x.event in odds)).length, said = list.reduce((a, x) => a + (odds[x.event] ?? 0), 0);
    const part = x => odds[x.event] ?? Math.max(0, 100 - said) / free, all = list.reduce((a, x) => a + part(x), 0);
    let k = u * all;
    return (all ? list.find(x => (k -= part(x)) < 0) : null) ?? list.at(-1);
  };

  return (now = sim) => {
    const { cases, every, time = {}, odds = {}, hands = {} } = now;
    for (const [id, o] of Object.entries(odds)) { const all = Object.values(o).reduce((a, b) => a + b, 0); if (all > 100) bad(`.odds: "${id}" adds up to ${all}`); }
    const arrows = {}, states = {}, ends = {}, moved = [], queued = [], ended = [], took = [], free = {}, come = dice(1);
    // Each case has its own dice, so that a slider changes only what it is about.
    let t = 0;
    const queue = Array.from({ length: cases }, (_, i) => ({ t: (t += -Math.log(1 - come()) * every), t0: t, ...start, roll: dice(1000 + i * 7919), n: 0 }));
    for (const id of Object.keys(hands)) free[id] = Array(Math.max(1, hands[id])).fill(0);
    // In the order of time, so that the first to come to a step is the first served.
    while (queue.length) {
      const c = queue.shift(), next = moves(c.at, c.v), s = states[c.at] ??= { visits: 0, wait: 0, work: 0, from: c.t, to: c.t };
      s.visits++;
      if (!next.length || next.every(x => x.at === '[*]')) { ends[c.at] = (ends[c.at] || 0) + 1; took.push(c.t - c.t0); ended.push({ t: c.t, at: c.at }); continue; }
      if (++c.n > 1000) bad(`: a case never ends, it is at "${c.at}" after 1000 steps`);
      const [lo, hi] = [time[c.at] ?? 0].flat(), long = lo + ((hi ?? lo) - lo) * c.roll(), desks = free[c.at];
      let begin = c.t;
      if (desks) { const k = desks.indexOf(Math.min(...desks)); begin = Math.max(c.t, desks[k]); desks[k] = begin + long; }
      if (begin > c.t) queued.push({ t: c.t, at: c.at, by: 1 }, { t: begin, at: c.at, by: -1 });
      s.wait += begin - c.t; s.work += long; s.to = Math.max(s.to, begin + long);
      const to = pick(next, odds[c.at], c.roll()), way = `${c.at}>${to.at}`;
      arrows[way] = (arrows[way] || 0) + 1;
      moved.push({ t: begin + long, way });
      Object.assign(c, { t: begin + long, at: to.at, v: to.v });
      let a = 0, b = queue.length;
      while (a < b) { const mid = (a + b) >> 1; if (queue[mid].t <= c.t) a = mid + 1; else b = mid; }
      queue.splice(a, 0, c);
    }
    for (const [id, s] of Object.entries(states)) s.busy = free[id] && s.to > s.from ? s.work / (free[id].length * (s.to - s.from)) : 0;
    took.sort((a, b) => a - b);
    for (const l of [moved, queued, ended]) l.sort((a, b) => a.t - b.t);
    const worst = Object.keys(states).sort((a, b) => states[b].wait - states[a].wait)[0];
    return { cases, arrows, states, ends, moved, queued, ended, half: took[Math.floor(cases * 0.5)], most: took[Math.floor(cases * 0.9)], slow: states[worst].wait > 0.1 * states[worst].work ? worst : null };
  };
}
