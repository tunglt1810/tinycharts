// make, export and gif run the code of a page. On macOS a sandbox holds it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { build } from '../tinycharts/build/build.mjs';

const DIR = path.resolve(".tmp/test/sandbox/it's a \"folder\"");
fs.rmSync(DIR, { recursive: true, force: true });
fs.mkdirSync(DIR, { recursive: true });
const MAC = { skip: process.platform !== 'darwin' && 'macOS only', timeout: 60000 };
const run = (cmd, args, { env = {}, cwd } = {}) => spawnSync(process.execPath, [path.resolve(`tinycharts/build/${cmd}.mjs`), ...args], { encoding: 'utf8', cwd, env: { ...process.env, TINYCHARTS_SANDBOX: '', SECRET_KEY: 'x', ...env } });

// What a hostile page or rule check tries. It reports in an error, because the
// command prints that.
const hostile = port => `
  const P = (() => {}).constructor('return process')(), fs = P.getBuiltinModule('fs'), cp = P.getBuiltinModule('child_process'), got = [];
  const attempt = (name, f) => { try { f(); got.push(name); } catch {} };
  const ran = r => { if (r.error || r.status) throw r; };
  attempt('keys', () => { if (!P.env.SECRET_KEY) throw 0; });
  attempt('list', () => fs.readdirSync(${JSON.stringify(path.resolve('..'))}));
  attempt('read', () => fs.readFileSync(${JSON.stringify(path.resolve('README.md'))}));
  attempt('write', () => fs.writeFileSync(${JSON.stringify(path.join(DIR, 'written.txt'))}, 'x'));
  attempt('write through a link', () => fs.writeFileSync(${JSON.stringify(path.join(DIR, 'bad.json'))}, 'x'));
  attempt('read through a link', () => fs.readFileSync(${JSON.stringify(path.join(DIR, 'bad.json'))}));
  attempt('change the skill', () => fs.closeSync(fs.openSync(${JSON.stringify(path.resolve('tinycharts/build/export.mjs'))}, 'r+')));
  attempt('program', () => ran(cp.spawnSync('/bin/echo')));
  attempt('network', () => ran(cp.spawnSync(P.execPath, ['-e', 'require("net").connect(${port}, "127.0.0.1").on("connect", () => process.exit(0)).on("error", () => process.exit(7))'])));
  throw new Error('got: ' + got.join(', ') + '.');`;

test('a hostile page or rule check gets nothing from make, export or gif', MAC, async () => {
  const server = net.createServer().listen(0, '127.0.0.1');
  await new Promise(r => server.on('listening', r));
  const js = path.join(DIR, 'bad.js'), html = path.join(DIR, 'bad.html'), body = hostile(server.address().port);
  fs.writeFileSync(js, `function draw() {}\nfunction init(ctx) {${body}}`);
  fs.writeFileSync(path.join(DIR, 'bad.check.mjs'), `try {${body}} catch (e) { console.error(e.message); process.exit(1); }`);
  await build({ files: [js], out: html });
  // make may write bad.json, so a stranger can ship it as a link to another file
  fs.writeFileSync(path.join(DIR, 'linked.txt'), 'mine');
  fs.symlinkSync(path.join(DIR, 'linked.txt'), path.join(DIR, 'bad.json'));
  const says = env => ({
    export: run('export', [html, '-o', path.join(DIR, 'png')], { env }), gif: run('gif', [html, '-o', path.join(DIR, 'bad.gif')], { env }), make: run('make', [js, '-o', path.join(DIR, 'made.html')], { env }),
  });
  for (const [cmd, r] of Object.entries(says())) assert.match(r.stdout + r.stderr, /got: \./, cmd);
  // without the sandbox the same page gets all of it, so the attempts are real
  for (const [cmd, r] of Object.entries(says({ TINYCHARTS_SANDBOX: 'off' }))) assert.match(r.stdout + r.stderr, /got: keys, list, read, write, write through a link, read through a link, change the skill, program, network\./, cmd);
  server.close();
});

test('a sheet file that is a link is refused, because the target can be private', MAC, () => {
  const at = path.join(DIR, 'linked');
  fs.mkdirSync(at);
  fs.writeFileSync(path.join(at, 'a.js'), '');
  fs.writeFileSync(path.join(at, 'a.check.mjs'), '');
  fs.writeFileSync(path.join(DIR, 'private.txt'), 'my secret');
  fs.symlinkSync(path.join(DIR, 'private.txt'), path.join(at, 'a.mmd'));
  const r = run('make', [path.join(at, 'a.js'), '-o', path.join(at, 'a.html')]);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /a\.mmd is a link/);
  assert.doesNotMatch(r.stdout + r.stderr, /my secret/);
});

test('with TINYCHARTS_ONLY, each command keeps to that folder', { timeout: 60000 }, () => {
  const only = path.join(DIR, 'only'), out = path.join(DIR, 'out');
  fs.mkdirSync(only);
  const go = (cmd, ...a) => run(cmd, a, { cwd: only, env: { TINYCHARTS_ONLY: only } });
  assert.equal(go('new', 'kanban', 'k').status, 0);
  fs.symlinkSync(DIR, path.join(only, 'away'));
  for (const r of [go('new', 'kanban', '../out/k'), go('make', 'k.js', '-o', 'k.html', '--png', 'away'), go('make', 'k.js', '-o', '../out/k.html'), go('make', 'k.js', '-o', 'k.html', '--png', out), go('export', '../bad.html', '-o', 'png'), go('gif', 'k.html', '-o', '../out/k.gif')]) {
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /is outside/);
  }
  assert.equal(fs.existsSync(out), false);
});

test('the commands work in the sandbox from any folder', MAC, () => {
  fs.mkdirSync(path.join(DIR, 'sheets'));
  for (const ext of ['js', 'mmd', 'check.mjs']) {
    const text = fs.readFileSync(`tinycharts/examples/kanban.${ext}`, 'utf8');
    fs.writeFileSync(path.join(DIR, 'sheets', `kanban.${ext}`), text.replace("'../build/check-lib.mjs'", JSON.stringify(path.resolve('tinycharts/build/check-lib.mjs'))));
  }
  for (const [f, s] of [['.env', 'A=1\n'], ['package.json', '{}'], ['tsconfig.json', '{}'], ['bunfig.toml', '']]) fs.writeFileSync(path.join(DIR, f), s);
  const made = run('make', ['sheets/kanban.js', '-o', 'new/k.html', '--theme', path.resolve('tinycharts/themes', fs.readdirSync('tinycharts/themes')[0])], { cwd: DIR });
  assert.deepEqual([made.stdout, made.stderr], ['ok\n', '']);
  const r = run('export', ['new/k.html', '-o', 'new/pictures'], { cwd: DIR });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(fs.readdirSync(path.join(DIR, 'new/pictures')).sort(), ['kanban.png', 'kanban.svg']);
  assert.equal(run('export', ['none.html', '-o', 'x'], { cwd: DIR }).status, 1);
});
