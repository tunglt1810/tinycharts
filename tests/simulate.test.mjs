// What if: many cases on the statechart, build/simulate.mjs and its panel.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseMmd } from '../tinycharts/build/mmd.mjs';
import { sheetOf } from '../tinycharts/build/check-lib.mjs';
import { machine } from '../tinycharts/build/machine.mjs';
import { simulator } from '../tinycharts/build/simulate.mjs';
import { build } from '../tinycharts/build/build.mjs';
import { openPage } from '../tinycharts/build/page.mjs';

const EX = 'tinycharts/examples/flowchart-tech';
const { LOGIC, SIM } = sheetOf(EX + '.js', 'SIM');
const SHOP = parseMmd(fs.readFileSync(EX + '.mmd', 'utf8'));
const shop = sim => simulator(SHOP, machine(SHOP, LOGIC), LOGIC.init, sim);
const DESK = parseMmd(`stateDiagram-v2
  [*] --> door
  door --> desk: walk
  desk --> home: pay
  desk --> back: complain
  home --> [*]
  back --> [*]
`);
const desk = sim => simulator(DESK, machine(DESK, {}), {}, { source: 'test', time: { desk: 10 }, ...sim })();
const near = (a, b, by) => assert.ok(Math.abs(a - b) <= by, `${a} is not near ${b}`);

test('a queue at one desk waits as long as the theory says', () => {
  // M/D/1: load 0.5, service 10, so the mean wait is 0.5 * 10 / (2 * 0.5) = 5
  const r = desk({ cases: 40000, every: 20, hands: { desk: 1 } });
  near(r.states.desk.wait / r.states.desk.visits, 5, 0.3);
  near(r.states.desk.busy, 0.5, 0.02);
  assert.equal(r.slow, 'desk');
});

test('a step with no limit has no queue, and then nothing holds the cases up', () => {
  const r = desk({ cases: 500, every: 1 });
  assert.equal(r.states.desk.wait, 0);
  assert.equal(r.slow, null);
  near(r.half, 10, 1e-6);
});

test('the odds split the cases, and every case ends once', () => {
  const r = desk({ cases: 10000, every: 5, odds: { desk: { complain: 30 } } });
  near(r.arrows['desk>back'], 3000, 150);
  assert.equal(r.ends.home + r.ends.back, 10000);
  assert.equal(r.arrows['door>desk'], 10000);
});

test('the run keeps when each case moved, waited and ended, in the order of time', () => {
  const r = desk({ cases: 2000, every: 12, hands: { desk: 1 } }), sorted = l => l.every((x, i) => !i || l[i - 1].t <= x.t);
  assert.ok(sorted(r.moved) && sorted(r.queued) && sorted(r.ended));
  assert.equal(r.moved.filter(x => x.way === 'door>desk').length, r.arrows['door>desk']);
  let n = 0;
  for (const q of r.queued) { n += q.by; assert.ok(n >= 0); }
  assert.equal(n, 0);
  assert.equal(r.ended.length, 2000);
});

test('the same numbers give the same result, and the guards still decide', () => {
  const run = shop(SIM);
  assert.deepEqual(run(SIM), run(SIM));
  const r = run({ ...SIM, odds: { ...SIM.odds, paying: { 'the bank declines': 0 } } });
  assert.equal(r.arrows['paying>declined'], undefined);
  assert.equal(r.arrows['fraud>review'], r.arrows['cart>identified'] - r.arrows['fraud>reserving']);
});

test('more guests make the fraud review the bottleneck, and one more reviewer clears it', () => {
  const run = shop(SIM), wait = r => r.states.review.wait / r.states.review.visits;
  const many = { ...SIM, odds: { ...SIM.odds, cart: { 'as guest': 45 } } }, r = run(many);
  assert.equal(r.slow, 'review');
  assert.ok(wait(run({ ...many, hands: { ...SIM.hands, review: 5 } })) < wait(r) / 10);
});

test('a wrong name in SIM is an error that says which', () => {
  for (const [bad, want] of [
    [{ time: { moon: 1 } }, /SIM.time: no state "moon"/], [{ hands: { moon: 1 } }, /SIM.hands: no state "moon"/],
    [{ odds: { desk: { fly: 1 } } }, /SIM.odds: no event "fly" at "desk"/], [{ odds: { desk: { complain: 130 } } }, /SIM.odds: "desk" adds up to 130/],
    [{ source: '' }, /SIM.source/], [{ knobs: [{ text: 'x', of: 'odds.desk.pay', min: 0, max: 1 }] }, /SIM.knobs: no number at odds.desk.pay/],
  ]) assert.throws(() => desk({ cases: 10, every: 1, ...bad }), want);
});

test('a case that can never end is an error', () => {
  const ring = parseMmd('stateDiagram-v2\n  [*] --> a\n  a --> b: go\n  b --> a: go\n');
  assert.throws(() => simulator(ring, machine(ring, {}), {}, { source: 'test', cases: 1, every: 1 })(), /never ends/);
});

test('the page shows the flow of the cases, and a slider changes it', { timeout: 60000 }, async () => {
  fs.mkdirSync('.tmp/test', { recursive: true });
  await build({ files: [EX + '.js'], out: '.tmp/test/sim.html' });
  const page = await (await openPage('.tmp/test/sim.html', {}, { frame: 250 })).ready(10000), { document } = page;
  const b = document.querySelector('#actions .sim'), text = () => document.querySelector('#sim .result').textContent;
  b.click();
  await page.run(3000);
  const count = () => +[...document.querySelectorAll('#fx .load')].find(g => g.dataset.id === 'cart>identified').querySelector('text').textContent;
  const early = count();
  assert.ok(early > 0 && early < 900, `${early} of 1000 after 3 s`);
  assert.ok(document.querySelector('#fx .cases').getAttribute('d').length > 100);
  assert.equal(document.querySelectorAll('#fx .slow').length, 0);
  await page.run(20000);
  assert.equal(page.error, null);
  assert.equal(count(), 1000);
  assert.equal(document.querySelector('#fx .cases'), null);
  assert.ok(document.querySelectorAll('#fx .load').length >= 20);
  assert.match(document.querySelector('#sim .source').textContent, /made up/i);
  const before = text(), guests = document.querySelector('#sim input');
  guests.value = '45';
  guests.dispatchEvent(new page.window.Event('input'));
  await page.run(500);
  assert.notEqual(text(), before);
  assert.match(text(), /fraud review/);
  assert.equal(document.querySelectorAll('#fx .slow').length, 1);
  guests.dispatchEvent(new page.window.Event('change'));
  await page.run(3000);
  assert.ok(count() < 900, 'the run plays again when the slider stops');
  [...document.querySelectorAll('#actions button')].find(x => x.textContent === 'next step').click();
  await page.run(3000);
  assert.equal(document.querySelectorAll('#fx .load, #fx .slow, #fx .cases, #fx .queue').length, 0);
  assert.equal(document.querySelector('#sim').hidden, true);
  page.close();
});
