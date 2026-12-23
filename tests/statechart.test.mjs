// The rules of a sheet are written once, in its LOGIC: the check proves them,
// the buttons run them, and make compares the page with them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { build } from '../tinycharts/build/build.mjs';
import { check, sheetOf } from '../tinycharts/build/check-lib.mjs';
import { openPage } from '../tinycharts/build/page.mjs';
import { audit } from '../tinycharts/build/audit.mjs';

const DIR = path.resolve('.tmp/test/statechart');
fs.mkdirSync(DIR, { recursive: true });
const MMD = `stateDiagram-v2
  [*] --> shut
  state pushed <<choice>>
  shut --> pushed: push
  pushed --> open: [unlocked]
  pushed --> shut: [else]
  shut --> shut: turn the key
  open --> shut: close
`;
const LOGIC = `const LOGIC = {
  init: { locked: true, pushes: 0 },
  guard: { unlocked: v => !v.locked },
  effect: { 'turn the key': v => ({ ...v, locked: !v.locked }), push: v => ({ ...v, pushes: Math.min(2, v.pushes + 1) }) },
};`;
const GOOD = `const j = ['shut', 'open'].indexOf(id); [AT, V] = [STORY[j ? 2 : 0].at, STORY[j ? 2 : 0].v]; show();`;
async function door(name, { press = '', goto = GOOD, state = 'ctx.state(AT, V)' } = {}) {
  const js = path.join(DIR, name + '.js'), out = path.join(DIR, name + '.html');
  fs.writeFileSync(path.join(DIR, name + '.mmd'), MMD);
  fs.writeFileSync(js, `const PLATE = 7;
${LOGIC}
let AT = 'shut', V = { ...LOGIC.init, seen: 0 };
function draw(seed) { begin(seed); finish(); }
function init(ctx) {
  const show = () => { draw(1); ${state}; };
  const STORY = ctx.run(['turn the key', 'push']);
  for (const e of ['push', 'turn the key', 'close']) ctx.button(e, () => {
    ${press}
    const to = ctx.fire(e, AT, V);
    if (!to) return ctx.no('No.');
    AT = to.at; V = to.v; show();
  });
  show();
  return { goto(id) { ${goto} }, story: ['shut', 'open'] };
}`);
  await build({ files: [js], out });
  return out;
}
const pressed = (page, label) => { [...page.document.querySelectorAll('#actions button')].find(b => b.textContent === label).click(); return page.window.audit.now(); };
async function auditOf(html) {
  const p = await (await openPage(html, { audit: 1 }, { frame: 500 })).ready(10000);
  try { return await audit(p); } finally { p.close(); }
}

test('a button fires an event of the statechart, through its guards, choices and effects', async () => {
  const p = await (await openPage(await door('fires'), { audit: 1 })).ready(10000);
  assert.deepEqual(pressed(p, 'push'), { at: 'shut', v: { locked: true, pushes: 1, seen: 0 } });
  assert.equal(pressed(p, 'close').at, 'shut');
  assert.equal(p.text('status'), 'No.');
  pressed(p, 'turn the key');
  assert.deepEqual(pressed(p, 'push'), { at: 'open', v: { locked: false, pushes: 2, seen: 0 } });
  p.close();
});

test('an event that the statechart does not have, or a story that it refuses, stops the sheet', async () => {
  for (const [name, press, says] of [['typo', "ctx.fire('pull', AT, V);", /no event "pull"/], ['story', "ctx.run(['turn the key', 'close']);", /"close" is refused at shut/]]) {
    const p = await (await openPage(await door(name, { press }), { audit: 1 })).ready(10000);
    pressed(p, 'push');
    assert.match(p.error, says);
    p.close();
  }
});

test('make finds nothing on a page that follows its statechart', async () => assert.deepEqual(await auditOf(await door('good')), []));

test('make finds a press that goes where no event leads', async () => {
  const lines = await auditOf(await door('jump', { press: "if (e === 'push') { AT = 'open'; V = { ...V, locked: false }; return show(); }" }));
  assert.match(lines.join('\n'), /^shut, press "push": no event leads from shut \{"locked":true,"pushes":0\} to open \{"locked":false,"pushes":0\}$/m);
});

test('make finds a state that opens with data the statechart never reaches', async () => {
  const lines = await auditOf(await door('data', { goto: `AT = id; V = { ...LOGIC.init, seen: 0 }; show();` }));
  assert.match(lines.join('\n'), /^open: the statechart never reaches open with \{"locked":true,"pushes":0\}$/m);
});

test('make asks for the data of the state', async () => {
  assert.match((await auditOf(await door('silent', { state: 'ctx.state(AT)' }))).join('\n'), /^shut: ctx\.state\(at, v\) needs the data of the state$/m);
});

test('make follows each of many things that share a statechart', async () => {
  const sheet = async (name, press) => {
    const js = path.join(DIR, name + '.js'), out = path.join(DIR, name + '.html');
    fs.writeFileSync(path.join(DIR, name + '.mmd'), 'stateDiagram-v2\n  [*] --> full\n  state sip <<choice>>\n  full --> sip: drink\n  sip --> empty: [last]\n  sip --> full: [else]\n');
    fs.writeFileSync(js, `const LOGIC = { init: [{ left: 1 }, { left: 3 }], guard: { last: v => v.left === 0 }, effect: { drink: v => ({ left: v.left - 1 }) } };
let CUPS;
const fresh = () => { CUPS = LOGIC.init.map(v => ({ at: 'full', v })); };
fresh();
function draw(seed) { begin(seed); finish(); }
function init(ctx) {
  const show = () => { draw(1); ctx.state(CUPS[0].at, CUPS); };
  const drink = () => { CUPS = CUPS.map(c => ctx.fire('drink', c.at, c.v) || c); };
  ctx.button('drink', () => { ${press} show(); });
  ctx.button('start again', () => { fresh(); show(); });
  show();
  return { goto(id) { fresh(); if (id === 'empty') drink(); show(); }, story: ['full', 'empty'] };
}`);
    await build({ files: [js], out });
    return auditOf(out);
  };
  assert.deepEqual(await sheet('cups', 'drink();'), []);
  assert.match((await sheet('spill', 'drink(); drink();')).join('\n'), /press "drink": no event leads from full \{"left":3\} to full \{"left":1\}/);
});

test('the check reads the rules from the sheet', async () => {
  await door('read');
  const { LOGIC: logic, PLATE } = sheetOf(path.join(DIR, 'read.js'), 'PLATE');
  assert.equal(PLATE, 7);
  const r = check({ mmd: path.join(DIR, 'read.mmd'), ...logic, rules: [{ rule: 'r', says: 's', holds: s => s.at !== 'open' || !s.locked }], mutants: { unlocked: true } });
  assert.match(r.checked, /All 2 rules hold/);
});

test('the check tells two states apart by data inside an object', () => {
  const mmd = 'stateDiagram-v2\n  [*] --> a\n  a --> a: add\n  a --> b: go [three]\n  b --> a: back\n';
  const r = check({ mmd, init: { cup: { n: 0 } }, guard: { three: v => v.cup.n === 3 }, effect: { add: v => ({ cup: { n: Math.min(3, v.cup.n + 1) } }) }, rules: [] });
  assert.match(r.checked, /All 1 rules hold/);
});
