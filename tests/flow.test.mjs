// kit/flow.js: the layout of a flow, from its statechart alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadKit } from './load-kit.mjs';
import { parseMmd } from '../tinycharts/build/mmd.mjs';

const k = loadKit();
const chart = f => parseMmd(fs.readFileSync(f, 'utf8'), f);
const SHOP = chart('tinycharts/examples/flowchart-tech.mmd'), RELEASE = chart('tests/fixtures/release.mmd'), TYRE = chart('tinycharts/examples/flowchart.mmd');
const FORK = parseMmd(`stateDiagram-v2
  [*] --> a
  a --> b: go
  a --> x: break
  a --> y: burn
  b --> c: go
  b --> a: undo
  c --> d: go
  c --> a: start again
  x --> d: patch
  y --> x: cool down
  y --> c: skip
  d --> [*]
`);
const ALL = { SHOP, RELEASE, FORK, TYRE };
const segs = a => a.pts.slice(1).map((p, i) => [a.pts[i], p]);
const boxOf = (F, id) => { const [x, y] = F.at[id], w = F.w(id); return [x - w / 2, y, x + w / 2, y + 40]; };

test('the main way is the first arrow of each step, and each failure stands beside its step', () => {
  const F = k.flowOf(SHOP);
  assert.deepEqual([...F.spine], ['cart', 'identified', 'address', 'method', 'paying', 'challenge', 'fraud', 'reserving', 'created', 'emailed', 'picking', 'shipped', 'delivered']);
  for (const [side, step] of [['address_bad', 'address'], ['declined', 'paying'], ['sca_failed', 'challenge'], ['review', 'fraud'], ['out_of_stock', 'reserving']]) assert.equal(F.at[side][1], F.at[step][1], side);
  const R = k.flowOf(RELEASE);
  assert.equal(R.spine.at(-1), 'live');
  assert.ok(R.at.rolled_back[1] > R.at.rolling_back[1] && R.at.reverted[1] > R.at.rolled_back[1]);
});

for (const [name, m] of Object.entries(ALL)) {
  test(`${name}: every state has its own place, and every arrow of the chart is drawn`, () => {
    const F = k.flowOf(m), leaves = m.states.filter(s => s.kind !== 'choice' && !m.initialOf.has(s.id));
    assert.deepEqual(Object.keys(F.at).sort(), leaves.map(s => s.id).sort());
    const boxes = leaves.map(s => boxOf(F, s.id));
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach(b => assert.ok(a[2] < b[0] || b[2] < a[0] || a[3] < b[1] || b[3] < a[1])));
    const has = (from, to) => F.arrows.some(a => a.from === from && a.to === to);
    for (const e of m.edges) if (F.at[e.from] && F.at[e.to]) assert.ok(has(e.from, e.to), `${e.from} → ${e.to}`);
  });

  test(`${name}: no arrow runs through a tag or along an arrow to another place`, () => {
    const F = k.flowOf(m);
    for (const a of F.arrows) for (const [p, q] of segs(a)) {
      assert.ok(p[0] === q[0] || p[1] === q[1], `${a.from} → ${a.to} is square`);
      for (const id of Object.keys(F.at)) {
        const [x0, y0, x1, y1] = boxOf(F, id);
        assert.ok(Math.max(p[0], q[0]) <= x0 || Math.min(p[0], q[0]) >= x1 || Math.max(p[1], q[1]) <= y0 || Math.min(p[1], q[1]) >= y1, `${a.from} → ${a.to} crosses ${id}`);
      }
      for (const b of F.arrows) if (b.from !== a.from && b.to !== a.to) for (const [r, s] of segs(b)) for (const d of [0, 1]) {
        if (p[d] !== q[d] || r[d] !== s[d] || Math.abs(p[d] - r[d]) > 5) continue;
        const e = 1 - d, over = Math.min(Math.max(p[e], q[e]), Math.max(r[e], s[e])) - Math.max(Math.min(p[e], q[e]), Math.min(r[e], s[e]));
        assert.ok(over < 6, `${a.from} → ${a.to} and ${b.from} → ${b.to} share ${over} px`);
      }
    }
  });
}

test('the words of an arrow come from its event and guard', () => {
  const F = k.flowOf(SHOP, { words: { 'method>paying': 'next step: pay' } }), w = (a, b) => F.arrows.find(x => x.from === a && x.to === b).words;
  assert.equal(w('cart', 'identified'), 'sign in, or as guest');
  assert.equal(w('address', 'method'), 'validate [valid address]');
  assert.equal(w('address', 'address_bad'), 'a wrong postcode');
  assert.equal(w('fraud', 'review'), '[else]');
  assert.equal(w('declined', 'paying'), 'retry [tries left], or another card');
  assert.equal(w('method', 'paying'), 'next step: pay');
  assert.throws(() => k.flowOf(SHOP, { words: { 'cart>delivered': 'x' } }), /no arrow cart>delivered/);
});

test('service boards stand clear of the flow, and the sheet is large enough for all of it', () => {
  const boards = Object.fromEntries('abcdefg'.split('').map(b => [b, { name: b, note: b }]));
  const does = Object.fromEntries(Object.keys(k.flowOf(SHOP).at).map((id, i) => [id, 'abcdefg'[i % 7]]));
  const F = k.flowOf(SHOP, { boards, does }), xs = F.arrows.flatMap(a => a.pts.map(p => p[0])), list = Object.values(F.boards);
  assert.deepEqual(['L', 'R'].map(s => list.filter(b => b.side === s).length), [4, 3]);
  for (const b of list) assert.ok(b.side === 'L' ? b.x + b.w < Math.min(...xs) : b.x > Math.max(...xs), b.side);
  assert.ok(Math.max(...list.map(b => b.x + b.w)) < F.size[0] && Math.max(...list.map(b => b.y + b.h)) < F.size[1]);
  assert.throws(() => k.flowOf(SHOP, { boards, does: { ...does, cart: 'zz' } }), /cart: no board "zz"/);
});

test('the token walks along the lane of an arrow that has one', () => {
  const F = k.flowOf(TYRE), back = F.arrows.find(a => a.from === 'pumped' && a.to === 'wheel_off');
  assert.deepEqual([...F.walk('pumped', 'wheel_off')], [F.token('pumped'), ...back.pts, F.token('wheel_off')]);
  assert.deepEqual([...F.walk('flat', 'wheel_off')], [F.token('flat'), F.token('wheel_off')]);
});

test('an arrow back to its own step goes round the token, and has only its own words', () => {
  const F = k.flowOf(TYRE), loop = F.arrows.find(a => a.from === a.to), [x, y] = F.token('tube_out');
  assert.ok(Math.min(...loop.pts.map(p => p[0])) < x - 11 && loop.pts[0][1] < y - 11 && loop.pts.at(-1)[1] > y + 11);
  assert.ok(F.text.some(t => t.s === 'feel the tyre'));
});
