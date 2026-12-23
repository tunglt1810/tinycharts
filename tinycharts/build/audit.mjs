// Finds what is wrong with a sheet that a person would see: it opens every
// state, plays the story and presses every button, on a page from page.mjs
// opened with audit=1.
import { createCanvas, DOMMatrix, Path2D } from '@napi-rs/canvas';
import { explore, keyOf } from './check-lib.mjs';
import { machine } from './machine.mjs';
import { bbox, ctm, isOff, polylines, shapePath } from './page.mjs';

const pen = createCanvas(1, 1).getContext('2d');
const inside = (path, x, y) => pen.isPointInPath(path, x, y);
// Most shapes are nowhere near, and the box says so much faster than the path.
const covered = ({ covers, path, near: [x0, y0, x1, y1] }, [x, y]) => covers && x >= x0 && x <= x1 && y >= y0 && y <= y1 && inside(path, x, y);
const at = (m, x, y) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];

// A presentation attribute, from the element or the nearest group that has it.
function paintOf(el, name, or) {
  for (let p = el; p && p.localName !== 'svg'; p = p.parentElement) {
    const v = p.style[name] || p.getAttribute(name);
    if (v) return v;
  }
  return or;
}

// The texts and the shapes of the sheet, in the order they are painted. Paths
// are in sheet pixels. A text's box is its own, before its transform.
function things(document) {
  const list = [];
  for (const el of document.querySelectorAll('#art text, #art path, #art rect, #art circle, #art ellipse, #art line, #art polyline, #art polygon')) {
    if (el.closest('defs, clippath') || isOff(el)) continue;
    const m = new DOMMatrix(ctm(el));
    if (el.localName === 'text') {
      const s = el.textContent.trim(), b = bbox(el);
      if (!s) continue;
      // The box spans the font's whole line; the inked letters fill about the
      // middle 60% of it.
      const box = { x0: b.x, y0: b.y + b.height * 0.2, x1: b.right, y1: b.y + b.height * 0.8 };
      const corners = [[box.x0, box.y0], [box.x1, box.y0], [box.x0, box.y1], [box.x1, box.y1]].map(p => at(m, ...p)), xs = corners.map(p => p[0]), ys = corners.map(p => p[1]);
      list.push({ s, m, box, corners, on: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }, spots: [0.02, 0.5, 0.98].map(k => at(m, box.x0 + (box.x1 - box.x0) * k, (box.y0 + box.y1) / 2)) });
      continue;
    }
    const fill = paintOf(el, 'fill', '#000'), see = +paintOf(el, 'opacity', 1), path = shapePath(el).transform(m);
    list.push({
      path, near: path.computeTightBounds(),
      covers: !/^(none|url)/.test(fill) && see * paintOf(el, 'fill-opacity', 1) > 0.6,
      solid: see * paintOf(el, 'fill-opacity', 1) > 0.95, who: el.closest('.person'), clip: el.closest('[clip-path]'),
      line: fill === 'none' && paintOf(el, 'stroke', 'none') !== 'none' && see * paintOf(el, 'stroke-opacity', 1) >= 0.4 ? polylines(path) : null,
    });
  }
  return list;
}

// Whether text b is clear of the box of text a, seen along the lines of a. The
// upright boxes of two slanted texts can meet when the texts do not.
function clear(a, b) {
  const back = a.m.inverse(), c = b.corners.map(p => at(back, ...p)), xs = c.map(p => p[0]), ys = c.map(p => p[1]);
  return Math.max(...xs) <= a.box.x0 || Math.min(...xs) >= a.box.x1 || Math.max(...ys) <= a.box.y0 || Math.min(...ys) >= a.box.y1;
}

// How far text t runs past the card it stands on, in px. The card is what lies
// right under point p of the text, when that is a rectangle to the text. A
// level in a tank or a bar is not a card: it is as wide, or as high, as the
// card below it that holds the whole text.
function pastCard(list, i, p) {
  const t = list[i], below = list.slice(0, i).filter(x => x.path && covered(x, p)), under = below.pop();
  if (!under) return 0;
  const card = new Path2D(under.path).transform(t.m.inverse()), [x0, y0, x1, y1] = card.computeTightBounds(), w = x1 - x0, h = y1 - y0;
  if (![[0.02, 0.05], [0.98, 0.05], [0.02, 0.95], [0.98, 0.95]].every(([u, v]) => inside(card, x0 + u * w, y0 + v * h))) return 0;
  const same = (a, b, k) => Math.abs(a[k] - b[k]) < 5 && Math.abs(a[k + 2] - b[k + 2]) < 5;
  const { on } = t, wide = Math.max(x0 - t.box.x0, t.box.x1 - x1), high = Math.max(y0 - t.box.y0, t.box.y1 - y1);
  if (below.some(({ near: n }) => n[0] <= on.x0 && n[1] <= on.y0 && n[2] >= on.x1 && n[3] >= on.y1 && same(n, under.near, high > wide ? 0 : 1))) return 0;
  return Math.max(wide, high);
}

// Whether a line that shows runs through the letters of text t.
function struck(list, i) {
  const t = list[i], back = t.m.inverse(), { x0, y0, x1, y1 } = t.box, h = y1 - y0;
  return list.some((l, j) => {
    if (!l.line) return false;
    let hit = 0;
    for (const pts of l.line) for (let k = 1; k < pts.length; k++) {
      const a = at(back, ...pts[k - 1]), b = at(back, ...pts[k]);
      if (Math.max(a[0], b[0]) < x0 || Math.min(a[0], b[0]) > x1 || Math.max(a[1], b[1]) < y0 || Math.min(a[1], b[1]) > y1) continue;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(len / 2);
      for (let s = 0; s < n; s++) {
        const u = (s + 0.5) / n, x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u;
        if (x < x0 + 3 || x > x1 - 3 || y < y0 + h * 0.15 || y > y1 - h * 0.15) continue;
        const p = at(t.m, x, y);
        if (!list.some((c, z) => z > j && c.path && covered(c, p))) hit += len / n;
      }
    }
    return hit > h / 2;
  });
}

// Where each person stands whose eyes and chin are all behind things that were
// painted later. A thing in a clipped group is cut off somewhere, so it counts
// only over people of the same group.
function hiddenFaces(document) {
  const list = things(document), last = new Map();
  list.forEach((x, i) => { if (x.who) last.set(x.who, i); });
  return [...last].flatMap(([el, i]) => {
    const m = new DOMMatrix(ctm(el)), clip = el.closest('[clip-path]'), spots = el.dataset.face.split(' ').map(p => at(m, ...p.split(',').map(Number)));
    const over = list.slice(i + 1).filter(x => x.solid && (!x.clip || x.clip === clip));
    return spots.every(p => over.some(x => covered(x, p))) ? [`face hidden: the person at ${spots[2].map(Math.round)}`] : [];
  });
}

// The faults of the sheet as it is now.
export function faults(document) {
  // the view box moves with the camera; the paper does not
  const { width: W, height: H } = bbox(document.getElementById('paper'));
  const list = things(document), texts = list.filter(x => x.s), lines = [];
  for (const { s, on } of texts) if (on.x0 < -1 || on.y0 < -1 || on.x1 > W + 1 || on.y1 > H + 1) lines.push(`off sheet: "${s}" at ${Math.round(on.x0)},${Math.round(on.y0)}`);
  texts.forEach((t, i) => {
    for (const other of texts.slice(i + 1)) {
      const a = t.on, { s, on: c } = other;
      // a lit overlay repeats its own label in the same place
      if (t.s === s && Math.abs(a.x0 - c.x0) < 4 && Math.abs(a.y0 - c.y0) < 4) continue;
      const w = Math.min(a.x1, c.x1) - Math.max(a.x0, c.x0), h = Math.min(a.y1, c.y1) - Math.max(a.y0, c.y0);
      const small = Math.min((a.x1 - a.x0) * (a.y1 - a.y0), (c.x1 - c.x0) * (c.y1 - c.y0));
      if (w > 0 && h > 0 && w * h > 0.2 * small && !clear(t, other) && !clear(other, t)) lines.push(`overlap: "${t.s}" and "${s}"`);
    }
  });
  list.forEach((t, i) => {
    if (!t.s) return;
    const past = Math.max(...t.spots.map(p => pastCard(list, i, p)));
    if (past > 2) lines.push(`past its card: "${t.s}" by ${Math.ceil(past)} px`);
    if (struck(list, i)) lines.push(`line through: "${t.s}"`);
  });
  return lines;
}

// What the page shows, against its own statechart. A sheet may keep more data
// than its LOGIC names. A sheet of many things that share one statechart has a
// list of starts in LOGIC.init, and gives ctx.state the list of { at, v }.
function judge({ chart, logic, now }) {
  if (!logic) return { wrong: () => [] };
  const m = { ...chart, initialOf: new Map(chart.initialOf) }, mc = machine(m, logic), starts = [logic.init].flat();
  const own = (v, k) => Object.fromEntries(Object.keys(starts[k]).map(name => [name, v[name]]));
  const things = s => s && (Array.isArray(s.v) ? s.v : [s]).map((x, k) => ({ at: x.at, v: x.v && own(x.v, k) }));
  const key = s => keyOf(s.at, s.v), say = s => `${s.at} ${JSON.stringify(s.v)}`;
  const known = starts.map(init => {
    const { order } = explore(m, mc, init, logic.limit);
    return { first: keyOf(order[0].at, order[0].vars), all: new Set(order.map(n => keyOf(n.at, n.vars))) };
  });
  return {
    // from: what the page showed before a press, or nothing
    wrong(from) {
      const was = things(from), is = things(now());
      if (!is?.every(s => s.v)) return ['ctx.state(at, v) needs the data of the state'];
      // a button may put all of many things back to the start
      const back = is.length > 1 && is.every((s, k) => key(s) === known[k].first);
      for (const [k, s] of is.entries()) {
        const old = was?.[k];
        if (old?.v && !back && key(old) !== key(s) && !mc.moves(old.at, old.v).some(n => keyOf(n.at, n.vars) === key(s))) return [`no event leads from ${say(old)} to ${say(s)}`];
        if (!known[k].all.has(key(s))) return [`the statechart never reaches ${s.at} with ${JSON.stringify(s.v)}`];
      }
      return [];
    },
  };
}

// Every fault, once, with the state it was first seen in. Throws when the
// sheet throws.
export async function audit(page) {
  const { document } = page, sheet = page.window.audit, seen = new Set(), lines = [], { wrong } = judge(sheet);
  const alive = where => { if (page.error) throw new Error(`${where}: error: ${page.error}`); };
  const look = (where, from, list = faults(document)) => {
    alive(where);
    for (const f of [...wrong(from), ...list]) if (!seen.has(f)) { seen.add(f); lines.push(`${where}: ${f}`); }
  };
  // Only here: a person who walks past a tree later is hidden for a moment, and
  // that is not a fault.
  for (const id of sheet.states) { sheet.goto(id); look(id, undefined, [...faults(document), ...hiddenFaces(document)]); }

  document.querySelector('#actions .run').click();
  await page.run(600000, () => document.body.dataset.played || page.error);
  look('Play all');

  const again = document.querySelector('#actions .replay');
  if (again) {
    again.click();
    await page.run(600000, () => document.body.dataset.played || page.error);
    // The log may leave the statechart, so only the picture is judged.
    alive('Replay');
    for (const f of faults(document)) if (!seen.has(f)) { seen.add(f); lines.push(`Replay: ${f}`); }
  }

  const many = document.querySelector('#actions .sim');
  if (many) { many.click(); await page.run(60000, () => !sheet.busy()); alive('What if'); }

  // Each button from each state: once to the end of its move, then twice more
  // with the first of them cut short.
  const buttons = () => [...document.querySelectorAll('#actions button:not(.run):not(.replay):not(.sim):not(.reset)')];
  for (const id of sheet.states) for (let i = 0; ; i++) {
    sheet.finish();
    sheet.goto(id);
    const b = buttons()[i];
    if (!b) break;
    const where = `${id}, press "${b.textContent}"`, from = sheet.now();
    b.click();
    await page.run(20000, () => !sheet.busy());
    await page.run(600);
    look(where, from);
    b.click();
    await page.run(200);
    b.click();
    sheet.finish();
    look(where, null, []);
  }

  // Then one long visit that mixes the buttons, in an order that is the same
  // for each make.
  sheet.goto(sheet.states[0]);
  for (let i = 0, n = 11; i < 40 && buttons().length; i++) {
    n = (n * 48271) % 2147483647;
    const b = buttons()[n % buttons().length], from = sheet.now();
    b.click();
    await page.run(20000, () => !sheet.busy());
    look(`mixed presses, ${from?.at ?? 'start'}, press "${b.textContent}"`, from);
  }
  return lines;
}
