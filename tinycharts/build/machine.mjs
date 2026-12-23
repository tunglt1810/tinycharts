// Runs a statechart from mmd.mjs with the guards and effects of a sheet. The
// check uses it, and the build puts it in the page, so it must not import.
export function machine(m, { guard = {}, effect = {} }) {
  const byId = new Map(m.states.map(s => [s.id, s]));
  const ancestors = id => { const a = []; for (let p = byId.get(id)?.parent; p; p = byId.get(p)?.parent) a.push(p); return a; };
  const enter = id => { while (m.initialOf.has(id)) id = m.initialOf.get(id); return id; };
  const target = e => (e.to === '[*]' ? (e.parent ? `${e.parent}/[*]` : '[*]') : enter(e.to));
  const out = m.edges.filter(e => e.from !== '[*]');
  const outgoing = at => {
    if (at === '[*]') return [];
    if (at.endsWith('/[*]')) { const p = at.slice(0, -4); return out.filter(e => e.from === p && !e.event); }
    const from = new Set([at, ...ancestors(at)]);
    return out.filter(e => from.has(e.from));
  };
  const name = e => e.event || (e.to === '[*]' ? 'finish' : `go to ${e.to}`);

  function enabled(e, vars, dropped) {
    if (!e.guard || e.guard === dropped) return true;
    if (e.guard === 'else') {
      return !out.some(o => o !== e && o.from === e.from && o.event === e.event && o.guard !== 'else' && enabled(o, vars, dropped));
    }
    return !!guard[e.guard](vars);
  }

  // All moves from one state: [{at, vars, via, edges}]. A choice is passed
  // straight through, so its arrows add no step of their own.
  function moves(at, vars, dropped, seen = new Set()) {
    const res = [];
    for (const e of outgoing(at)) {
      if (!enabled(e, vars, dropped)) continue;
      const v = effect[e.event] ? effect[e.event](vars) : vars;
      const to = target(e);
      if (byId.get(to)?.kind === 'choice') {
        if (seen.has(to)) throw new Error(`choice ${to} loops back to itself`);
        for (const c of moves(to, v, dropped, new Set([...seen, to]))) res.push({ ...c, via: name(e), edges: [e, ...c.edges], choices: [to, ...c.choices] });
      } else res.push({ at: to, vars: v, via: name(e), edges: [e], choices: [] });
    }
    return res;
  }
  // The same moves, for one event: where it leads, or null when it is refused.
  function fire(event, at, vars) {
    if (!out.some(e => e.event === event)) throw new Error(`the statechart has no event "${event}"`);
    const to = moves(at, vars).find(x => x.edges[0].event === event);
    return to ? { at: to.at, v: to.vars } : null;
  }

  return { moves, fire, ancestors, out, enter };
}
