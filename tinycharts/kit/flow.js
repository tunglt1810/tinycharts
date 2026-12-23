/* Tinycharts kit: a flow laid out from its statechart. The main way runs down
   the middle, the ways off it stand beside it, and each service has a board.
   flowOf works out the places, and draws nothing. */

const _TAGH = 40, _LANE = 16;
const _wrapW = (s, size, maxW) => {
  const lines = [];
  for (const w of String(s).split(/\s+/).filter(Boolean)) {
    const next = lines.length ? lines.at(-1) + ' ' + w : w;
    if (lines.length && textW(next, size) <= maxW) lines[lines.length - 1] = next; else lines.push(w);
  }
  return lines;
};

// The arrows between states that have a tag: a choice is passed straight
// through, and an arrow that leaves a group leaves each state in it.
function _flowArrows(chart) {
  const initial = new Map(chart.initialOf), byId = new Map(chart.states.map(s => [s.id, s]));
  const enter = id => { while (initial.has(id)) id = initial.get(id); return id; };
  const choice = id => byId.get(id)?.kind === 'choice', list = [];
  const inside = (id, g) => { for (let p = byId.get(id).parent; p; p = byId.get(p).parent) if (p === g) return true; return false; };
  const real = chart.edges.filter(e => e.from !== '[*]' && e.to !== '[*]'), said = (e, g) => [e, g && `[${g}]`].filter(Boolean).join(' ');
  const add = (from, to, words) => {
    const was = list.find(a => a.from === from && a.to === to);
    if (!was) list.push({ from, to, says: words ? [words] : [] });
    else if (words && !was.says.includes(words)) was.says.push(words);
  };
  const ends = (id, seen = []) => real.filter(e => e.from === id && !seen.includes(id)).flatMap(e => (choice(e.to) ? ends(e.to, [...seen, id]).map(x => ({ to: x.to, guard: [e.guard, x.guard].filter(Boolean).join(', ') })) : [{ to: e.to, guard: e.guard }]));
  const done = new Set();
  for (const e of real) {
    if (choice(e.from)) continue;
    if (!choice(e.to)) { add(e.from, enter(e.to), said(e.event, e.guard)); continue; }
    if (done.has(e.from + '>' + e.to)) continue;
    done.add(e.from + '>' + e.to);
    // As many events as ways out: each event is named for the way it makes.
    const events = real.filter(x => x.from === e.from && x.to === e.to), ways = ends(e.to);
    ways.forEach((w, i) => {
      const own = events.length === ways.length ? events[i].event : i ? '' : events.map(x => x.event).join(' / ');
      add(e.from, enter(w.to), said(own, w.guard === 'else' && own ? '' : w.guard));
    });
  }
  const leaves = chart.states.filter(s => s.kind !== 'choice' && !initial.has(s.id)).map(s => s.id);
  const own = new Set(list.filter(a => !initial.has(a.from)).map(a => a.from));
  return { leaves, start: enter(chart.initial), own, arrows: list.flatMap(a => (initial.has(a.from) ? leaves.filter(id => inside(id, a.from) && id !== a.to).map(id => ({ ...a, from: id, group: a.from })) : [a])) };
}

// chart: CHART, the statechart of the sheet. words: other words for an arrow,
// {'from>to': '…'}. boards: {key: {name, note, tint, side?}}, does: {state: board}.
function flowOf(chart, { spine = null, words = {}, boards = null, does = {}, top = 250, step = 92 } = {}) {
  const { leaves, start, own, arrows } = _flowArrows(chart), label = Object.fromEntries(chart.states.map(s => [s.id, s.label]));
  if (!spine) {
    spine = [start];
    for (let next; (next = arrows.find(a => a.from === spine.at(-1) && !a.group && !spine.includes(a.to))); ) spine.push(next.to);
  }
  for (const a of arrows) a.words = words[a.from + '>' + a.to] ?? a.says.join(', or ');
  for (const w of Object.keys(words)) if (!arrows.some(a => a.from + '>' + a.to === w)) throw new Error(`flowOf: no arrow ${w}`);
  for (const [id, b] of Object.entries(does)) if (!boards?.[b]) throw new Error(`flowOf: ${id}: no board "${b}"`);

  // ---- rows: a state off the main way stands beside the step that leads to it
  const row = new Map(spine.map((id, i) => [id, i])), sides = leaves.filter(id => !spine.includes(id)), taken = new Set();
  const seat = (id, r) => { while (taken.has(r)) r++; taken.add(r); row.set(id, r); };
  const from = (id, test) => arrows.filter(a => a.to === id && a.from !== id && test(a)).map(a => a.from);
  const late = [];
  for (const id of sides) {
    const r = from(id, a => !a.group && spine.includes(a.from)).map(p => row.get(p)).find(r => !taken.has(r));
    if (r === undefined) late.push(id); else seat(id, r);
  }
  while (late.length) {
    const ready = late.findIndex(id => from(id, a => !a.group).every(p => row.has(p))), [id] = late.splice(Math.max(0, ready), 1);
    const before = from(id, a => !a.group).filter(p => row.has(p)).map(p => row.get(p)), group = from(id, a => a.group && spine.includes(a.from)).map(p => row.get(p));
    seat(id, before.length ? Math.max(...before) + (before.length && !group.length ? 1 : 0) : group.length ? Math.min(...group) : spine.length);
  }

  // ---- the way of each arrow. A lane is an upright run in the gap between
  // the two columns (G) or right of the second one (R); arrows to one place share it.
  const Y = id => top + row.get(id) * step, main = id => spine.includes(id), lanes = { G: [], R: [] };
  const lane = (col, a, y0, y1, kind) => {
    const key = a.to + kind, lo = Math.min(y0, y1), hi = Math.max(y0, y1), was = lanes[col].find(l => l.key === key);
    if (was) { was.lo = Math.min(was.lo, lo); was.hi = Math.max(was.hi, hi); return was; }
    return lanes[col][lanes[col].push({ key, lo, hi }) - 1];
  };
  // A state in a group that has no arrow of its own leaves by the group's.
  const kept = arrows.filter(a => !a.group || main(a.from) || !own.has(a.from));
  for (const a of kept) {
    const s = row.get(a.from), t = row.get(a.to), ys = Y(a.from), yt = Y(a.to);
    a.dashed = t < s || (t === s && main(a.to));
    if (a.from === a.to) a.way = 'loop';
    else if (main(a.from) && main(a.to) && t === s + 1) a.way = 'down';
    else if (!main(a.from) && !main(a.to) && t === s + 1) a.way = 'under';
    else if (main(a.from) !== main(a.to) && s === t) a.way = main(a.from) ? 'off' : 'back';
    else if (main(a.from) || (main(a.to) && Math.abs(t - s) <= 2)) {
      const y0 = ys + (main(a.from) ? 20 : 36);
      a.way = !main(a.to) ? 'gapside' : t > s ? 'gaptop' : 'gapback';
      a.lane = lane('G', a, y0, yt + { gapside: 13, gaptop: -16, gapback: 29 }[a.way], a.way);
    } else {
      a.way = main(a.to) ? 'far' : 'round';
      a.lane = lane('R', a, ys + 12, yt + (a.way === 'far' ? -16 : 28), a.way);
    }
  }
  for (const col of ['G', 'R']) {
    lanes[col].sort((a, b) => a.hi - a.lo - (b.hi - b.lo));
    lanes[col].forEach((l, i) => { l.n = 0; while (lanes[col].slice(0, i).some(o => o.n === l.n && o.lo < l.hi + 8 && l.lo < o.hi + 8)) l.n++; });
  }
  const count = col => Math.max(0, ...lanes[col].map(l => l.n + 1));

  // ---- the words: left of the main way, and right of each state off it
  const text = [], sayMain = spine.map((id, i) => {
    const out = kept.filter(a => a.from === id && main(a.to) && a.words && !a.group), next = out.filter(a => a.way === 'down').map(a => a.words);
    return [...next, ...out.filter(a => a.way !== 'down').map(a => (a.way === 'loop' ? a.words : `${a.words}: ${label[a.to]}`))].flatMap(w => _wrapW(w, 17, 350));
  });
  const saySide = sides.map(id => {
    const get = test => [...new Set(kept.filter(a => test(a) && a.words).map(a => a.words))].join(', or ');
    return [get(a => a.to === id && main(a.from)), get(a => a.from === id && !a.group)].flatMap(w => _wrapW(w, 15, 250));
  });

  // ---- the columns, from left to right
  const tagW = id => Math.max(150, textW(label[id], 17, 'cap') + 44), sideW = Math.max(150, ...sides.map(tagW)), mainW = Math.max(...spine.map(tagW));
  const wOf = id => (main(id) ? tagW(id) : sideW), BW = 640, keys = Object.keys(boards || {});
  const sideOf = (k, i) => boards[k].side || (i < Math.ceil(keys.length / 2) ? 'L' : 'R'), onR = spine.filter(id => does[id] && sideOf(does[id], keys.indexOf(does[id])) === 'R');
  const wide = (list, size) => Math.max(0, ...list.flat().map(l => textW(l, size)));
  let left = boards ? 110 + BW + 180 : 90;
  const inner = Math.max(mainW / 2 + 40, 16 + wide(sayMain, 17)), gap = Math.max(110, 60 + _LANE * count('G')), off = 30 + _LANE * count('R');
  const total = inner + mainW / 2 + (sides.length ? gap + sideW + off + wide(saySide, 15) : 0);
  if (!boards) left = Math.max(left, (1400 - total) / 2);
  const X = left + inner, GX = X + mainW / 2 + 26, FX = X + mainW / 2 + gap + sideW / 2, RX = FX + sideW / 2 + 22, NX = FX + sideW / 2 + off;
  const at = Object.fromEntries([...spine, ...sides].map(id => [id, [main(id) ? X : FX, Y(id)]]));
  const L = id => at[id][0] - wOf(id) / 2 - 4, R = id => at[id][0] + wOf(id) / 2 + 4;
  for (const a of kept) {
    const [x, y] = at[a.from], [u, v] = at[a.to], g = a.lane && (/^gap/.test(a.way) ? GX : RX) + a.lane.n * _LANE;
    a.pts = {
      // wide enough for the token to rest inside it
      loop: () => [[L(a.from), y + 4], [L(a.from) - 34, y + 4], [L(a.from) - 34, y + 36], [L(a.from), y + 36]],
      down: () => [[x, y + 44], [x, v - 4]], under: () => [[x, y + 44], [x, v - 4]],
      off: () => [[R(a.from), y + 13], [L(a.to), y + 13]], back: () => [[L(a.from), y + 29], [R(a.to), y + 29]],
      gapside: () => [[R(a.from), y + 20], [g, y + 20], [g, v + 13], [L(a.to), v + 13]],
      gaptop: () => [[main(a.from) ? R(a.from) : L(a.from), y + (main(a.from) ? 20 : 36)], [g, y + (main(a.from) ? 20 : 36)], [g, v - 16], [u + 20, v - 16], [u + 20, v - 4]],
      gapback: () => [[main(a.from) ? R(a.from) : L(a.from), y + (main(a.from) ? 20 : 36)], [g, y + (main(a.from) ? 20 : 36)], [g, v + 29], [R(a.to), v + 29]],
      round: () => [[R(a.from), y + 12], [g, y + 12], [g, v + 28], [R(a.to), v + 28]],
      far: () => [[R(a.from), y + 12], [g, y + 12], [g, v - 16], [u + 20, v - 16], [u + 20, v - 4]],
    }[a.way]();
  }
  spine.forEach((id, i) => sayMain[i].forEach((s, n) => text.push({ s, x: X - 16, y: Y(id) + 74 - (sayMain[i].length - 1) * 9 + n * 19, size: 17, anchor: 'end' })));
  sides.forEach((id, i) => saySide[i].forEach((s, n) => text.push({ s, x: NX, y: Y(id) + 17 + n * 19, size: 15, anchor: 'start' })));

  // ---- the boards, and the dotted link from each step to its board
  const end = top + Math.max(...row.values()) * step + _TAGH, F = { chart, spine, sides, at, arrows: kept, text, label, does, w: wOf, boards: {}, links: [] };
  if (boards) {
    const linkX = NX + wide(saySide, 15) + 24, rx = linkX + 12 * onR.length + 24, half = Math.max(...['L', 'R'].map(s => keys.filter((k, i) => sideOf(k, i) === s).length));
    const h = Math.min(330, Math.max(270, (end - top - 20 - 15 * (half - 1)) / half)), n = { L: 0, R: 0 };
    keys.forEach((k, i) => { const side = sideOf(k, i); F.boards[k] = { key: k, tint: '#e9e4d4', ...boards[k], side, x: side === 'L' ? 110 : rx, y: top + 30 + n[side]++ * (h + 15), w: BW, h }; });
    F.busY = Math.max(end, top + 30 + half * (h + 15) - 15) + 40;
    F.size = [Math.ceil(rx + BW + 110), Math.ceil(F.busY + 175)];
    for (const id of spine) {
      const b = F.boards[does[id]], y = Y(id), mid = b && b.y + b.h / 2;
      if (b?.side === 'L') F.links.push([[L(id) - 36, y + 20], [left, y + 20], [b.x + b.w + 4, mid + 30]]);
      if (b?.side === 'R') {
        const x = linkX + 12 * onR.indexOf(id), low = sides.some(s => row.get(s) === row.get(id));
        F.links.push([...(low ? [[R(id) - 24, y + 46], [R(id) - 24, y + 62], [x, y + 62]] : [[R(id) + 2, y + 20], [x, y + 20]]), [x, mid + 40], [b.x - 4, mid + 40]]);
      }
    }
  } else F.size = [Math.max(1400, Math.ceil(left + total + 90)), Math.max(1400, end + 170)];
  F.token = id => [L(id) - 16, Y(id) + 20];
  // the token's way: straight, or along the lane of the arrow
  F.walk = (a, b) => [F.token(a), ...(kept.find(x => x.from === a && x.to === b && x.lane)?.pts || []), F.token(b)];
  // where a message rests on a board, and its way along the bus to another
  const spot = b => [b.side === 'L' ? b.x + 70 : b.x + b.w - 70, b.y + b.h - 26], port = b => [b.side === 'L' ? 70 : F.size[0] - 70, b.y + b.h / 2];
  F.spot = k => spot(F.boards[k]);
  F.mail = (a, b) => {
    if (a === b) return [];
    const p = F.boards[a], q = F.boards[b];
    return [spot(p), port(p), ...(p.side === q.side ? [] : [[port(p)[0], F.busY], [port(q)[0], F.busY]]), port(q), spot(q)];
  };
  return F;
}

// Draws a flow. now: the state it is in. trail: the points the token has
// walked. scene: {board: () => draw}, on a ground board at the origin. pill:
// board => its own state, in a few words. bus: the words on the wire.
function drawFlow(F, { now, trail = [], scene = {}, pill: pillOf = null, bus = '', mail = PAL.sky } = {}) {
  const wire = '#b3aa9d', list = Object.values(F.boards), here = F.does[now];
  OX = 0; OY = 0;
  if (trail.length > 1) out.push(`<path d="${pathOf(trail)}" fill="none" stroke="${RED}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" opacity=".18"/>`);
  if (list.length) {
    const [W] = F.size, first = s => { const b = list.find(x => x.side === s); return b ? b.y + b.h / 2 : F.busY; };
    line([[70, first('L')], [70, F.busY], [W - 70, F.busY], [W - 70, first('R')]], { w: 1.4, col: wire, over: 0, amp: 0.3 });
    for (const b of list) { const y = b.y + b.h / 2; flowArrow(b.side === 'L' ? [[70, y], [b.x - 4, y]] : [[W - 70, y], [b.x + b.w + 4, y]], { col: wire, w: 1.4 }); }
    if (bus) _text(W / 2, F.busY - 10, bus, { size: 15, col: MUTE, anchor: 'middle' });
  }
  for (const b of list) {
    const { x, y, w, h } = b, r = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], lit = b.key === here;
    fill(r, b.tint, { amp: 0.4 }); rim(r, 1.2);
    if (lit) litRing([[x - 7, y - 7], [x + w + 7, y - 7], [x + w + 7, y + h + 7], [x - 7, y + h + 7]]);
    _text(x + 20, y + 34, b.name, { cls: 'cap', size: 19, fit: w / 2 });
    if (b.note) _text(x + 20, y + 58, b.note, { size: 15, col: LEAD, fit: w / 2 });
    OX = x + w / 2 + 70; OY = y + h / 2 + 40;
    board(-110, -70, 220, 140, 8, '#efe9da', PAL.tan);
    scene[b.key]?.();
    OX = 0; OY = 0;
    const p = pillOf?.(b.key);
    if (p) pill(x + w - textW(p, 15) / 2 - 30, y + 30, p, { lit });
  }
  for (const pts of F.links) out.push(`<path class="link" d="${pathOf(pts)}" fill="none" stroke="#a89c8a" stroke-width="1.7" stroke-dasharray="0.1 5.6" stroke-linecap="round"/>`);
  for (const a of F.arrows) group(`class="arrow" data-from="${a.from}" data-to="${a.to}" data-way="${a.pts.map(p => p.map(n1)).join(' ')}"`, () => flowArrow(a.pts, a.group && F.spine.includes(a.from) ? { dashed: true, col: '#9a9187', w: 1.2 } : { dashed: a.dashed }));
  for (const t of F.text) _text(t.x, t.y, t.s, { cls: 'it route', size: t.size, anchor: t.anchor });
  for (const [id, [x, y]] of Object.entries(F.at)) {
    const w = F.w(id);
    group(`data-state="${id}"`, () => {
      tag(x - w / 2, y, w, F.label[id]);
      out.push('<g class="on">');
      litRing([[x - w / 2 - 6, y - 6], [x + w / 2 + 6, y - 6], [x + w / 2 + 6, y + 46], [x - w / 2 - 6, y + 46]]);
      nowTag(x + w / 2 - 32, y - 8);
      out.push('</g>');
    });
  }
  if (here) group('id="msg"', () => message(...at(...F.spot(here)), 30, { col: mail }));
  group('id="token"', () => {
    const [tx, ty] = F.token(now);
    shape(oval(tx, ty, 11, 11, 16), RED, { w: 1.2 }); out.push(`<circle cx="${n1(tx)}" cy="${n1(ty)}" r="3.5" fill="${PAPER}"/>`);
  });
}

// The token walks from one state to the next, then the message goes from board
// to board. then gets the points of the walk, for the trail.
function flowWalk(ctx, F, from, to, then = () => {}, via = []) {
  const $ = id => document.getElementById(id), pts = F.walk(from, to), stops = [F.does[from], ...via, F.does[to]].filter(Boolean);
  const mail = stops.slice(1).flatMap((k, i) => F.mail(stops[i], k).slice(i ? 1 : 0));
  hops(ctx, $('token'), pts.map(p => at(...p)), { then: () => (mail.length ? hops(ctx, $('msg'), mail.map(p => at(...p)), { arc: 16, rest: 80, then: () => then(pts) }) : then(pts)) });
}
