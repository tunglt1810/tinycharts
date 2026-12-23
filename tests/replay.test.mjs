// A real log, played on a sheet: build/replay.mjs and make --log.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { parseMmd } from '../tinycharts/build/mmd.mjs';
import { sheetOf } from '../tinycharts/build/check-lib.mjs';
import { replay, readLog } from '../tinycharts/build/replay.mjs';
import { machine } from '../tinycharts/build/machine.mjs';
import { openPage } from '../tinycharts/build/page.mjs';

const EX = 'tinycharts/examples/flowchart-tech';
const { LOGIC, LOG } = sheetOf(EX + '.js', 'LOG');
const m = parseMmd(fs.readFileSync(EX + '.mmd', 'utf8'));
const play = (names, events = LOG.events) => replay(m, machine(m, LOGIC), LOGIC.init, names.map(name => ({ name })), events);
const PAID = ['session.login', 'address.entered', 'address.valid', 'shipping.chosen', 'charge.succeeded', '3ds.passed', 'radar.scored'];
fs.mkdirSync('.tmp/test', { recursive: true });

test('an allowed log walks the statechart to its end', () => {
  const s = play([...PAID, 'stock.held', 'email.sent', 'pick.started', 'parcel.handed_over', 'parcel.delivered']);
  assert.equal(s.at(-1).at, 'delivered');
  assert.ok(s.every(x => x.ok));
});

test('a refused line stays where it is, and the log goes on from there when it can', () => {
  const s = play([...PAID, 'stock.held', 'email.sent', 'pick.started', 'parcel.handed_over', 'order.cancelled', 'parcel.delivered']).slice(-2);
  assert.deepEqual([s[0].ok, s[0].at, s[0].claims], [false, 'shipped', 'cancelled']);
  assert.match(s[0].why, /"cancel order" is not allowed at "shipped"/);
  assert.deepEqual([s[1].ok, s[1].at, s[1].jumped], [true, 'delivered', undefined]);
});

test('a skipped step is refused once, and the log goes on from where it says it is', () => {
  const s = play(['session.guest', ...PAID.slice(1), 'stock.held', 'email.sent', 'pick.started']);
  assert.deepEqual(s.filter(x => !x.ok).map(x => [x.name, x.at, x.claims]), [['stock.held', 'review', 'created']]);
  assert.deepEqual([s.at(-2).jumped, s.at(-1).at], ['created', 'picking']);
});

test('a line that ends in another state than the statechart gives is refused', () => {
  const s = play(['session.guest', ...PAID.slice(1)], { ...LOG.events, 'radar.scored': 'score > reserving' }).at(-1);
  assert.deepEqual([s.ok, s.at, s.claims], [false, 'fraud', 'reserving']);
  assert.match(s.why, /goes to "fraud review", not to "stock reservation"/);
});

test('a name with no entry in the map is kept apart, and a wrong map is an error', () => {
  const s = play(['session.login', 'page.viewed'])[1];
  assert.deepEqual([s.unknown, s.at], [true, 'identified']);
  assert.throws(() => play(['x'], { x: 'fly' }), /no event "fly"/);
  assert.throws(() => play(['x'], { x: 'score > moon' }), /no state "moon"/);
});

test('a log is read as JSON lines or a JSON list, in time order, with only its times and names', () => {
  const rows = [{ ts: '2026-12-01T10:00:05Z', event: 'b', email: 'mai@example.com' }, { ts: '2026-12-01T10:00:01Z', event: 'a' }], how = { time: 'ts', name: 'event' };
  const want = [{ t: Date.parse(rows[1].ts), clock: '10:00:01', name: 'a' }, { t: Date.parse(rows[0].ts), clock: '10:00:05', name: 'b' }];
  assert.deepEqual(readLog(rows.map(r => JSON.stringify(r)).join('\n') + '\n', how), want);
  assert.deepEqual(readLog(JSON.stringify(rows), how), want);
  assert.throws(() => readLog('{"ts":"2026-12-01T10:00:01Z"}', how), /line 1: no "event"/);
  assert.throws(() => readLog('{"ts":"soon","event":"a"}', how), /line 1: "ts" is not a time: soon/);
  assert.throws(() => readLog('{"ts":1,"event":"a"}\nnot json', how), /line 2: not JSON/);
  assert.throws(() => readLog('\n', how), /no lines/);
});

test('make --log puts a replay button on the page, and the refused steps show in red', { timeout: 120000 }, async () => {
  const r = spawnSync(process.execPath, ['tinycharts/build/make.mjs', EX + '.js', '--log', EX + '.log.jsonl', '-o', '.tmp/test/replay.html'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /note: log: 18 lines, 15 allowed, 2 refused, 1 not in the map/);
  assert.doesNotMatch(fs.readFileSync('.tmp/test/replay.html', 'utf8'), /example\.com/);
  const page = await (await openPage('.tmp/test/replay.html', {}, { frame: 500 })).ready(10000), { document } = page;
  document.querySelector('#actions .replay').click();
  await page.run(600000, () => document.body.dataset.played || page.error);
  assert.equal(page.error, null);
  assert.equal(document.querySelectorAll('#fx .refused').length, 2);
  assert.equal(document.querySelectorAll('#log li.bad').length, 2);
  assert.equal(document.querySelectorAll('#log li').length, 18);
  document.querySelector('#actions .run').click();
  assert.equal(document.querySelectorAll('#fx .refused').length, 0);
  page.close();
});

test('make --log needs one sheet that has a LOG', () => {
  const r = spawnSync(process.execPath, ['tinycharts/build/make.mjs', 'tinycharts/examples/cycle.js', '--log', EX + '.log.jsonl', '-o', '.tmp/test/nolog.html'], { encoding: 'utf8' });
  assert.notEqual(r.status, 0);
  assert.match(r.stdout + r.stderr, /cycle: --log needs a LOG in the sheet/);
});
