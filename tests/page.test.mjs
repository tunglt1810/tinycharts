// The page and the painter that make, export and gif use in place of a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { build } from '../tinycharts/build/build.mjs';
import { openPage, bbox } from '../tinycharts/build/page.mjs';
import { audit } from '../tinycharts/build/audit.mjs';
import { painter } from '../tinycharts/build/paint.mjs';
import { layout } from '../tinycharts/build/letters.mjs';

const DIR = path.resolve('.tmp/test/native');
fs.mkdirSync(DIR, { recursive: true });
// A sheet with one state a; init is the body of its init(ctx).
async function sheet(name, { art = '', init = '', goto = '' } = {}) {
  const js = path.join(DIR, name + '.js'), out = path.join(DIR, name + '.html');
  fs.writeFileSync(js, `function draw(seed) { begin(seed); out.push(${JSON.stringify(art)}); finish(); }
function init(ctx) { ${init}; return { goto(id, play) { ctx.state(id); ${goto} }, story: ['a'] }; }`);
  await build({ files: [js], out });
  return out;
}
const run = (cmd, ...args) => spawnSync(process.execPath, [`tinycharts/build/${cmd}.mjs`, ...args], { encoding: 'utf8', timeout: 15000 });
async function pixel(page, x, y, p = painter(page)) {
  return [...(await p.paint()).getContext('2d').getImageData(x, y, 1, 1).data.slice(0, 3)];
}
const FFMPEG = { skip: spawnSync('ffmpeg', ['-version']).error && 'no ffmpeg' };
const RED = [255, 0, 0], SQUARE = '<rect id="sq" x="1200" y="1300" width="20" height="20" fill="#f00"/>';
const TWEEN = 'tween(ctx, 650, k => { document.body.dataset.k = k; });';

test('animation frames keep coming at a rate that is not a whole number of ms', async () => {
  const html = await sheet('rates', { init: 'let n = 0; const f = () => { document.body.dataset.n = ++n; requestAnimationFrame(f); }; f()' });
  for (const fps of [30, 24, 12, 10]) {
    const p = await (await openPage(html, {}, { frame: 1000 / fps })).ready(10000), n0 = +p.document.body.dataset.n;
    for (let i = 0; i < 10 * fps; i++) await p.run(1000 / fps);
    assert.ok(Math.abs(+p.document.body.dataset.n - n0 - 10 * fps) <= 1, `${fps} fps: ${p.document.body.dataset.n - n0} frames in 10 s`);
    p.close();
  }
});

test('a move reaches its end, at the rate of the audit and at any GIF rate', async () => {
  const html = await sheet('ends', { goto: TWEEN });
  const p = await (await openPage(html, {}, { frame: 500 })).ready(10000);
  p.document.querySelector('#actions button.run').click();
  await p.run(10000, () => p.document.body.dataset.played);
  assert.equal(p.document.body.dataset.k, '1');
  p.close();
  for (const start of [0, 13, 37, 61, 88]) {
    const g = await (await openPage(html, { gif: 1 })).ready(10000);
    await g.run(start);
    g.document.querySelector('#actions button.run').click();
    await g.run(1500);
    assert.equal(g.document.body.dataset.k, '1', `begun at ${start} ms`);
    g.close();
  }
});

test('a press during a move of two parts starts from the end of both', async () => {
  const p = await (await openPage(await sheet('parts', { init: "let n = 0; ctx.button('go', () => { document.body.dataset.from = n; tween(ctx, 650, () => {}, () => tween(ctx, 650, () => {}, () => { n++; })); })" }))).ready(10000);
  const go = [...p.document.querySelectorAll('#actions button')].find(b => b.textContent === 'go');
  go.click();
  await p.run(200);
  go.click();
  assert.equal(p.document.body.dataset.from, '1');
  p.close();
});

test('timers of 0 ms let the clock go on', FFMPEG, async () => {
  const html = await sheet('zero', { goto: 'const t = performance.now(), f = () => { if (performance.now() - t < 200) setTimeout(f, 0); else document.body.dataset.z = "1"; }; f();' });
  const r = run('gif', html, '--max', '3', '--width', '100', '-o', path.join(DIR, 'zero.gif'));
  assert.equal(r.status, 0, r.stderr + r.error);
});

test('setInterval runs on the page clock and stops when cleared', async () => {
  const html = await sheet('interval', { init: 'let n = 0; const id = setInterval(() => { document.body.dataset.n = ++n; if (n === 5) clearInterval(id); }, 50)' });
  const p = await openPage(html);
  await p.run(160);
  assert.equal(p.document.body.dataset.n, '3');
  await p.run(1000);
  assert.equal(p.document.body.dataset.n, '5');
  p.close();
});

test('gif stops with an error when ffmpeg stops, and keeps the old file', FFMPEG, async () => {
  const good = await sheet('plain'), bad = await sheet('midway', { goto: 'if (play) setTimeout(() => { throw new Error("boom midway"); }, 300);' });
  const locked = path.join(DIR, 'locked');
  fs.mkdirSync(locked, { recursive: true });
  fs.chmodSync(locked, 0o555);
  const r = run('gif', good, '-o', path.join(locked, 'a.gif'));
  assert.equal(r.status, 1, `${r.error}`);
  assert.match(r.stderr, /ffmpeg exited/);
  const old = path.join(DIR, 'old.gif');
  fs.writeFileSync(old, 'old');
  const b = run('gif', bad, '-o', old);
  assert.match(b.stderr, /boom midway/);
  assert.equal(fs.readFileSync(old, 'utf8'), 'old');
  assert.ok(!fs.existsSync(old + '.part'));
});

test('a style attribute gives colours and hides shapes', async () => {
  const sq = (x, style) => `<rect x="${x}" y="1300" width="20" height="20" fill="#00f" style="${style}"/>`;
  const p = await (await openPage(await sheet('style', { art: sq(1200, 'fill:#f00') + sq(1240, 'fill:#f00;visibility:hidden') + sq(1280, 'display:none') }), { bare: 1 })).ready(10000);
  assert.deepEqual(await pixel(p, 1210, 1310), RED);
  for (const x of [1250, 1290]) assert.ok((await pixel(p, x, 1310))[1] > 200, 'paper');
  p.close();
});

test('the now marks drop in again when a state lights again', async () => {
  const p = await (await openPage(await sheet('again', { art: '<g id="s" data-state="a"><g class="on"><rect x="1200" y="1300" width="20" height="20" fill="#f00"/></g></g>' }))).ready(10000);
  const paint = painter(p), s = p.document.getElementById('s'), look = () => pixel(p, 1210, 1310, paint);
  for (let i = 0; i < 2; i++) {
    s.setAttribute('class', 'lit pop');
    assert.notDeepEqual(await look(), RED, `light ${i + 1} begins unseen`);
    await p.run(400);
    assert.deepEqual(await look(), RED);
    s.setAttribute('class', '');
    await look();
  }
  p.close();
});

test('marks of a state that is not lit are neither drawn nor measured', async () => {
  const p = await (await openPage(await sheet('dark', { art: `<g id="s" data-state="a"><g class="on">${SQUARE}</g></g>` }), { bare: 1 })).ready(10000);
  const width = () => bbox(p.document.getElementById('sq')).width;
  assert.notDeepEqual(await pixel(p, 1210, 1310), RED);
  assert.equal(width(), 0);
  p.document.getElementById('s').setAttribute('class', 'lit');
  assert.deepEqual(await pixel(p, 1210, 1310), RED);
  assert.equal(width(), 20);
  p.close();
});

test('a line and a polygon have the box of their points', async () => {
  const p = await openPage(await sheet('points', { art: '<line id="l" x1="5" y1="1" x2="25" y2="9"/><polygon id="g" points="0,0 30,0 30,12"/>' }));
  assert.deepEqual(['l', 'g'].map(id => { const b = bbox(p.document.getElementById(id)); return [b.x, b.y, b.width, b.height]; }), [[5, 1, 20, 8], [0, 0, 30, 12]]);
  p.close();
});

test('hidden things have no box', async () => {
  const p = await openPage(await sheet('hidden', { art: '<g id="g"><rect width="10" height="10"/><g style="display:none"><rect id="r" width="500" height="9"/></g><rect display="none" width="700" height="9"/></g>' }));
  assert.equal(bbox(p.document.getElementById('g')).width, 10);
  assert.equal(bbox(p.document.getElementById('r')).width, 0);
  p.close();
});

test('a text with paint-order stroke keeps its colour over the outline', async () => {
  const p = await (await openPage(await sheet('outline', { art: '<text x="700" y="700" font-size="60" fill="#f00" stroke="#fff" stroke-width="16" paint-order="stroke">I</text>' }))).ready(10000);
  const { data } = (await painter(p).paint()).getContext('2d').getImageData(690, 640, 60, 70);
  let red = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] > 240 && data[i + 1] < 20 && data[i + 2] < 20) red++;
  assert.ok(red > 50, `${red} red pixels`);
  p.close();
});

test('an emoji of several code points stays one letter', async () => {
  const p = await openPage(await sheet('emoji', { art: '<text id="t" class="it" font-size="40" x="1000" y="1300">👩‍💻🇻🇳❤️👍🏽ế</text>' }));
  assert.deepEqual(layout(p.document.getElementById('t')).letters.map(l => l.ch), ['👩‍💻', '🇻🇳', '❤️', '👍🏽', 'ế']);
  p.close();
});

test('an exported SVG with xlink:href is whole XML', async () => {
  const p = await (await openPage(await sheet('xlink', { art: '<defs><path id="q" d="M0 0h9"/></defs><use xlink:href="#q"/>' }), { export: 1 })).ready(10000);
  assert.match(p.text('svgout'), /<use href="#q"/);
  assert.doesNotMatch(p.text('svgout'), /xlink:/);
  p.close();
});

test('make names the sheet that throws while it loads', () => {
  const js = path.join(DIR, 'boom.js');
  for (const ext of ['.mmd', '.check.mjs']) fs.writeFileSync(path.join(DIR, 'boom' + ext), fs.readFileSync('tests/fixtures/door' + ext, 'utf8').replaceAll('../../tinycharts', path.resolve('tinycharts')).replaceAll('door', 'boom'));
  fs.writeFileSync(js, fs.readFileSync('tests/fixtures/door.js', 'utf8') + "\nthrow new Error('boom top');");
  const r = run('make', js, '-o', path.join(DIR, 'boom.html'));
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /^boom: error: boom top$/m);
});

test('an animation moves a shape along the clock and lets go at the end', async () => {
  const p = await (await openPage(await sheet('moves', { art: SQUARE }))).ready(10000), paint = painter(p);
  let ended = 0;
  p.document.getElementById('sq').animate([{ transform: 'translate(0px,0px)' }, { transform: 'translate(-100px,0px)' }], { duration: 400 }).onfinish = () => { ended++; };
  await p.run(200);
  assert.deepEqual(await pixel(p, 1160, 1310, paint), RED, 'half way');
  assert.equal(ended, 0);
  await p.run(200);
  assert.equal(ended, 1);
  assert.deepEqual(await pixel(p, 1210, 1310, paint), RED, 'back in its place');
  p.close();
});

test('a CSS transform takes the place of the attribute, about its own box', async () => {
  const art = SQUARE.replace('/>', ' transform="translate(-900 0)" style="transform:scale(3);transform-box:fill-box;transform-origin:center"/>');
  const p = await (await openPage(await sheet('about', { art }), { bare: 1 })).ready(10000);
  assert.deepEqual(await pixel(p, 1185, 1285), RED);
  p.close();
});

// What the audit says of a sheet with one state a.
async function auditOf(name, parts) {
  const p = await (await openPage(await sheet(name, parts), { audit: 1 }, { frame: 500 })).ready(10000);
  try { return await audit(p); } finally { p.close(); }
}
const words = (x, y, s, extra = '') => `<text class="it" x="${x}" y="${y}" font-size="20" ${extra}>${s}</text>`;

test('the audit finds text off the sheet', async () => {
  const lines = await auditOf('off', { art: words(1390, 700, 'off the edge') });
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^a: off sheet: "off the edge"/);
});

test('the audit finds text on slanted text, but not text beside it', async () => {
  const slope = words(500, 600, 'a long line of words that slants', 'transform="rotate(-30 500 600)"');
  assert.deepEqual(await auditOf('beside', { art: slope + words(520, 510, 'near it') }), []);
  assert.deepEqual(await auditOf('upon', { art: slope + words(560, 565, 'on it') }), ['a: overlap: "a long line of words that slants" and "on it"']);
});

test('the audit finds text past its card, turned or not', async () => {
  const card = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="#fffdf6"/>`;
  const art = card(100, 100, 400, 300) + card(120, 120, 60, 30) + words(125, 142, 'a long name that runs on') + words(125, 200, 'inside')
    + `<g transform="translate(700 700) rotate(-30)">${card(0, 0, 60, 30)}${words(5, 22, 'on a slope')}${card(0, 50, 200, 30)}${words(5, 72, 'it fits')}</g>`;
  const lines = await auditOf('cards', { art });
  assert.equal(lines.length, 2, lines.join('\n'));
  assert.match(lines[0], /^a: past its card: "a long name that runs on" by \d+ px$/);
  assert.match(lines[1], /^a: past its card: "on a slope" by \d+ px$/);
});

test('fit makes a text as wide as its card at most, in both hand fonts', async () => {
  const words = ['FLOWERS', 'operating room', 'WAREHOUSE', 'illicit'];
  for (const [name, more] of [['fit', ''], ['fitviet', 'phòng mổ']]) {
    const js = path.join(DIR, name + '.js'), out = path.join(DIR, name + '.html'), list = more ? [...words, more, 'ĐƯỜNG ƯỚT'] : words;
    fs.writeFileSync(js, `function draw(seed) { begin(seed); for (const s of ${JSON.stringify(list)}) for (const cls of ['it', 'cap']) _text(700, 700, s, { cls, size: 40, fit: 180, anchor: 'middle' }); finish(); }
function init(ctx) { draw(1); return { goto(id) { ctx.state(id); }, story: ['a'] }; }`);
    await build({ files: [js], out });
    const p = await (await openPage(out)).ready(10000);
    for (const t of p.document.querySelectorAll('#art text')) {
      const { width } = bbox(t), size = +t.getAttribute('font-size');
      assert.ok(width <= 183 && (width >= 164 || size === 40), `${name}: ${t.textContent} is ${width} px at size ${size}`);
    }
    p.close();
  }
});

test('the audit finds a person whose face is hidden, but not one behind glass or in a mask', async () => {
  const init = `begin(1); person(300, 700); person(500, 700); person(700, 700); person(900, 700);
    const over = (x, y, w, h, more = '') => out.push('<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="#456" ' + more + '/>');
    over(270, 600, 60, 60); over(470, 600, 60, 60, 'fill-opacity=".5"'); over(688, 637, 24, 14); over(904, 600, 40, 60); finish();`;
  const p = await (await openPage(await sheet('faces', { init }), { audit: 1 })).ready(10000), lines = await audit(p);
  p.close();
  assert.equal(lines.length, 1, lines.join('\n'));
  assert.match(lines[0], /^a: face hidden: the person at 300,6\d\d$/);
});

test('the level in a tank or a bar is not a card', async () => {
  const art = '<rect x="100" y="100" width="200" height="300" fill="#fffdf6"/><rect x="102" y="248" width="196" height="150" fill="#bcd4e4"/>' + words(150, 260, '80 L')
    + '<rect x="100" y="600" width="300" height="30" fill="#fffdf6"/><rect x="100" y="600" width="160" height="30" fill="#bcd4e4"/>' + words(200, 622, 'half done');
  assert.deepEqual(await auditOf('levels', { art }), []);
});

test('the audit finds a line through text, unless something covers the line', async () => {
  const line = y => `<path d="M80 ${y}C200 ${y} 300 ${y} 500 ${y}" fill="none" stroke="#333"/>`;
  const art = line(193) + words(120, 200, 'struck') + line(293) + '<rect x="100" y="270" width="200" height="40" fill="#fffdf6"/>' + words(120, 300, 'on a tag') + line(408) + words(120, 400, 'underlined');
  assert.deepEqual(await auditOf('lines', { art }), ['a: line through: "struck"']);
});

test('the audit presses each button, and names the one that throws or draws a fault', async () => {
  const button = body => `ctx.button('fine', () => {}); ctx.button('poke', () => { ${body} })`;
  await assert.rejects(auditOf('throws', { init: button('null.x') }), /^Error: a, press "poke": error: /);
  await assert.rejects(auditOf('later', { init: button('tween(ctx, 650, () => {}, () => null.x)') }), /^Error: a, press "poke": error: /);
  await assert.rejects(auditOf('twice', { init: 'let n = 0; ' + button('if (++n === 3) null.x') }), /^Error: a, press "poke": error: /);
  const lines = await auditOf('draws', { init: button(`document.getElementById('art').insertAdjacentHTML('beforeend', '${words(1390, 700, 'too far')}')`) });
  assert.match(lines[0], /^a, press "poke": off sheet: "too far"/);
});

test('a text is as wide as in a browser', async () => {
  const text = (id, cls) => `<text id="${id}" class="${cls}" font-size="1000">ten things, one evening</text>`;
  const p = await openPage(await sheet('wide', { art: text('t', 'tt') + text('u', 'it') })), width = id => bbox(p.document.getElementById(id)).width;
  // widths from a browser's getBBox; .it adds .5px to each letter
  assert.ok(Math.abs(width('t') - 11424) < 12);
  assert.ok(Math.abs(width('u') - 13422.7 - 23 * 0.5) < 14);
  p.close();
});

test('accented letters that the sheet fonts lack come from a font that has them', async () => {
  const p = await openPage(await sheet('accents', { art: '<text id="t" class="it" font-size="16">aő</text>' }));
  assert.deepEqual(layout(p.document.getElementById('t')).letters.map(l => l.fam), ['Gaegu', 'Helvetica']);
  p.close();
});

test('gif records Play all at the asked size, to the end of the story', FFMPEG, async () => {
  const out = path.join(DIR, 'plays.gif'), r = run('gif', await sheet('plays', { goto: TWEEN }), '--width', '280', '-o', out);
  assert.equal(r.status, 0, r.stderr);
  const probe = spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-show_entries', 'stream=width,height,nb_read_frames', '-of', 'csv=p=0', out], { encoding: 'utf8' });
  const [w, h, frames] = probe.stdout.trim().split(',').map(Number);
  assert.deepEqual([w, h], [280, 280]);
  // .6 s before the play, a .65 s move, 1.1 s to read it, 1 s at the end
  assert.ok(frames >= 33 && frames <= 36, `${frames} frames`);
});
