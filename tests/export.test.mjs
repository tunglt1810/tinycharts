import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { build } from '../tinycharts/build/build.mjs';
import { check } from '../tinycharts/build/check-lib.mjs';
import { openPage } from '../tinycharts/build/page.mjs';
import { layout } from '../tinycharts/build/letters.mjs';

const DIR = path.resolve('.tmp/test/export');
const HTML = path.join(DIR, 'door.html');
const run = (...args) => execFileSync(process.execPath, ['tinycharts/build/export.mjs', HTML, '--sheet', 'door', ...args], { encoding: 'utf8' });

before(() => {
  fs.rmSync(DIR, { recursive: true, force: true });
  execFileSync(process.execPath, ['tinycharts/build/build.mjs', 'tests/fixtures/door.js', '-o', HTML]);
  run('--state', 'open', '-o', path.join(DIR, 'one'));
  run('--story', '--svg', '-o', path.join(DIR, 'story'));
});

test('the PNG is the sheet at 1400 by 1400', () => {
  const b = fs.readFileSync(path.join(DIR, 'one', 'door-open.png'));
  assert.equal(b.toString('latin1', 1, 4), 'PNG');
  assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [1400, 1400]);
});

test('the SVG carries its fonts and the state', () => {
  const s = fs.readFileSync(path.join(DIR, 'one', 'door-open.svg'), 'utf8');
  assert.match(s, /@font-face/);
  assert.match(s, /data-state="open"/);
  assert.match(s, /^<svg [^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.equal((s.match(/class="on"/g) || []).length, 1, 'only the lit state keeps its marks');
});

test('another SVG reader opens the SVG', async () => {
  const img = await loadImage(path.join(DIR, 'one', 'door-open.svg'));
  assert.deepEqual([img.width, img.height], [1400, 1400]);
});

test('the PNG looks like the page in a browser', () => looksLike('door-open.png', path.join(DIR, 'one', 'door-open.png')));

test('a sheet in Vietnamese has every letter from its own fonts, in the page, the PNG and the SVG', async () => {
  const html = path.join(DIR, 'viet.html');
  execFileSync(process.execPath, ['tinycharts/build/build.mjs', 'tests/fixtures/viet.js', '-o', html]);
  execFileSync(process.execPath, ['tinycharts/build/export.mjs', html, '--state', 'cho', '-o', DIR]);
  const families = s => [...new Set([...s.matchAll(/@font-face\{font-family:"([^"]+)"/g)].map(m => m[1]))].sort();
  for (const f of [html, path.join(DIR, 'viet-cho.svg')]) assert.deepEqual(families(fs.readFileSync(f, 'utf8')), ['Fraunces', 'Playpen Sans']);
  const page = await openPage(html, { bare: 1, state: 'cho' });
  const used = new Set([...page.document.querySelectorAll('#art text')].flatMap(t => layout(t).letters.map(l => l.fam)));
  page.close();
  assert.deepEqual([...used].sort(), ['Fraunces', 'Playpen Sans']);
  await looksLike('viet-cho.png', path.join(DIR, 'viet-cho.png'));
});

test('the page of a sheet in Vietnamese has no English around the sheet', async () => {
  const js = path.join(DIR, 'khung.js'), html = path.join(DIR, 'khung.html');
  fs.writeFileSync(js, fs.readFileSync('tests/fixtures/viet.js', 'utf8').replace("out.push('</g>'); });", "nowTag(700, 1180); out.push('</g>'); });"));
  fs.writeFileSync(js.replace('.js', '.mmd'), 'stateDiagram-v2\n  [*] --> cho\n  cho --> cho: đợi [còn hàng]\n  cho --> cho: trả lại\n');
  fs.writeFileSync(js.replace('.js', '.json'), JSON.stringify(check({ mmd: js.replace('.js', '.mmd'), init: { n: 0 }, guard: { 'còn hàng': v => v.n < 2 }, effect: { 'đợi': v => ({ n: v.n + 1 }), 'trả lại': () => ({ n: 0 }) }, limit: 50, rules: [{ rule: 'Hai lần', says: 'Không đợi quá hai lần.', holds: s => s.n <= 2 }], mutants: { 'còn hàng': true } })));
  execFileSync(process.execPath, ['tinycharts/build/build.mjs', js, '-o', html, '--logic']);
  const page = await (await openPage(html)).ready(10000), { document } = page;
  document.getElementById('logicBtn').click();
  assert.equal(document.documentElement.getAttribute('lang'), 'vi');
  const words = [...document.querySelectorAll('#top, #side, #zoom, #logic, #art .now')].map(e => e.textContent + ' ' + [...e.querySelectorAll('[aria-label]')].map(x => x.getAttribute('aria-label')).join(' ')).join(' ');
  assert.doesNotMatch(words, /\b(all|charts?|reset|show|hide|try|fit|zoom|close|previous|next|now|full|screen|rules?|states?|steps?|breaks?|holds?|guard|every|each|the)\b/i);
  assert.match(words, /Chạy hết[\s\S]*Bỏ điều kiện còn hàng/);
  page.close();
});

test('a sheet in English keeps its fonts, whatever language its comments are in', async () => {
  const js = path.join(DIR, 'english.js');
  fs.writeFileSync(js, '// Đây là cửa\n/* mở cửa */\n' + fs.readFileSync('tests/fixtures/door.js', 'utf8'));
  const html = fs.readFileSync(await build({ files: [js], out: path.join(DIR, 'english.html') }), 'utf8');
  assert.match(html, /font-family:"Gaegu"/);
  assert.doesNotMatch(html, /Playpen/);
});

// The references are screenshots of the pages in a real browser. After a wanted
// change of the look, put a new screenshot (1400 by 1400, #bare=1&state=<id>) there.
async function looksLike(ref, png) {
  const [a, b] = await Promise.all([path.resolve('tests/fixtures', ref), png].map(async f => {
    const c = createCanvas(1400, 1400).getContext('2d');
    c.drawImage(await loadImage(f), 0, 0);
    return c.getImageData(0, 0, 1400, 1400).data;
  }));
  let off = 0;
  for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 48) off++;
  assert.ok(off / (1400 * 1400) < 0.01, `${off} pixels differ`);
}

test('--story writes one file per story step, numbered from 01', () => {
  assert.deepEqual(fs.readdirSync(path.join(DIR, 'story')).sort(), ['door-01-shut.svg', 'door-02-open.svg', 'door-03-shut.svg']);
});

test('a sheet that never gets ready fails after 10 s', () => {
  const bad = path.join(DIR, 'door5.html');
  execFileSync(process.execPath, ['tinycharts/build/build.mjs', 'tests/fixtures/door5.js', '-o', bad]);
  assert.throws(() => execFileSync(process.execPath, ['tinycharts/build/export.mjs', bad, '-o', path.join(DIR, 'bad')], { stdio: 'pipe' }),
    e => /export: sheet not ready after 10 s/.test(e.stderr) && /At most 4 event buttons/.test(e.stderr));
});

test('an unknown state fails the export and writes nothing', () => {
  const out = path.join(DIR, 'nope');
  assert.throws(() => execFileSync(process.execPath, ['tinycharts/build/export.mjs', HTML, '--sheet', 'door', '--state', 'nope', '--svg', '-o', out], { encoding: 'utf8', stdio: 'pipe' }),
    e => /Unknown state: nope/.test(String(e.stderr)));
  assert.ok(!fs.existsSync(path.join(out, 'door-nope.svg')));
});
