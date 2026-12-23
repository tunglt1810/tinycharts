// Plays a real log on the statechart of a sheet. The build puts replay() in the
// page, so this file must not import.

// lines: [{name}]. events: {log name: 'event'} or {log name: 'event > state'},
// when the event alone does not say which arrow the log means.
export function replay(m, mc, init, lines, events) {
  const byId = new Map(m.states.map(s => [s.id, s])), label = id => `"${byId.get(id).label}"`;
  const leaves = m.states.filter(s => s.kind !== 'choice' && !m.initialOf.has(s.id)).map(s => s.id);
  let here = { at: mc.enter(m.initial), v: init };
  // Where the last refused line says that it went. The next line decides
  // whether the log really went there.
  let claimed = null;
  return lines.map(line => {
    const means = events[line.name];
    if (!means) return { ...line, unknown: true, ok: true, at: here.at };
    const [event, want] = means.split(' > ');
    if (want && !byId.has(want)) throw new Error(`LOG: "${line.name}": the statechart has no state "${want}"`);
    const go = p => { const to = mc.fire(event, p.at, p.v); return to && (!want || to.at === want) ? to : null; };
    let to = go(here), jumped;
    if (!to && claimed && (to = go(claimed))) jumped = claimed.at;
    if (to) { here = to; claimed = null; return { ...line, ok: true, ...to, ...(jumped ? { jumped } : {}) }; }
    const real = mc.fire(event, here.at, here.v);
    claimed = leaves.map(at => go({ at, v: here.v })).find(Boolean) ?? (want ? { at: want, v: here.v } : null);
    const why = real ? `"${event}" goes to ${label(real.at)}, not to ${label(want)}` : `"${event}" is not allowed at ${label(here.at)}`;
    return { ...line, ok: false, at: here.at, claims: claimed?.at, why };
  });
}

// The times and the names of a log, and nothing else of it: a page is shared,
// and a log has emails and tokens in it.
export function readLog(src, { time, name }) {
  const list = src.trim().startsWith('[') ? JSON.parse(src).map((r, i) => [r, i + 1]) : src.split('\n').flatMap((l, i) => {
    if (!l.trim()) return [];
    try { return [[JSON.parse(l), i + 1]]; } catch { throw new Error(`log: line ${i + 1}: not JSON`); }
  });
  if (!list.length) throw new Error('log: no lines');
  return list.map(([r, n]) => {
    if (typeof r[name] !== 'string') throw new Error(`log: line ${n}: no "${name}"`);
    const t = +new Date(r[time]);
    if (Number.isNaN(t)) throw new Error(`log: line ${n}: "${time}" is not a time: ${r[time]}`);
    return { t, clock: String(r[time]).match(/\d\d:\d\d:\d\d/)?.[0] ?? new Date(t).toISOString().slice(11, 19), name: r[name] };
  }).sort((a, b) => a.t - b.t);
}
