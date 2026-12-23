// Every example sheet: its files, its rules, and a clean make (which audits
// every state, plays the story, presses every button and finds states with no mark on the sheet).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import { TYPES } from '../tinycharts/build/types.mjs';

const EX = 'tinycharts/examples/', REF = 'tinycharts/references/';
// flowchart-tech is a second flowchart template, for a long technical flow.
// icon-board and kit-catalogue show the objects and the kit; they have no type.
const SHOWCASE = ['icon-board', 'kit-catalogue'];
const KEYS = [...TYPES.map(t => t.slug), 'flowchart-tech', ...SHOWCASE];
// The makes take over a minute one by one, so they run side by side, on half of
// the processors: other test files run at the same time.
const make = key => new Promise(done => execFile(process.execPath, ['tinycharts/build/make.mjs', `${EX}${key}.js`, '-o', `.tmp/test/examples/${key}.html`], (err, stdout, stderr) => done({ err, says: stdout + stderr })));
const lanes = Array(Math.ceil(os.availableParallelism() / 2)).fill(Promise.resolve());
const made = Object.fromEntries(KEYS.map((key, i) => [key, lanes[i % lanes.length] = lanes[i % lanes.length].then(() => make(key))]));

for (const key of KEYS) {
  test(`${key}: files, rules, make, a mark for every state`, { timeout: 120000 }, async () => {
    for (const ext of ['js', 'mmd', 'check.mjs']) assert.ok(fs.existsSync(`${EX}${key}.${ext}`), `${key}.${ext}`);
    const ref = key.replace(/-tech$/, '');
    if (!SHOWCASE.includes(key)) assert.ok(fs.existsSync(`${REF}${ref}.md`), `references/${ref}.md`);
    const { err, says } = await made[key];
    assert.ok(!err, says);
    const json = JSON.parse(fs.readFileSync(`${EX}${key}.json`, 'utf8'));
    assert.match(json.checked, /All \d+ rules hold\./);
  });
}
