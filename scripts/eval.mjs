// Measure the skill on hard chart types: a new session draws each sheet from
// one prompt, then score measures the result. Not part of the skill.
// bun scripts/eval.mjs run [slug...] [--model <model>]   starts claude -p, which uses your quota
// bun scripts/eval.mjs score                              reads .tmp/eval, starts no session
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { spawn, spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { createCanvas } from '@napi-rs/canvas';
import { build } from '../tinycharts/build/build.mjs';
import { openPage } from '../tinycharts/build/page.mjs';
import { painter } from '../tinycharts/build/paint.mjs';
import { NO_ENV, sandbox } from '../tinycharts/build/sandbox.mjs';

const DIR = path.resolve('.tmp/eval'), EXAMPLES = path.resolve('tinycharts/examples');
// The prompt does not name the type: the choice of the type is part of the test.
const PROMPTS = {
  market: ['annotated-scene', 'Use tinycharts. Draw a Saturday morning at a farmers\' market as one picture that I can click: the stalls go up, the market opens, the rush, a rain shower, the packing up. I want to see everything that goes on in the place at once.'],
  bus: ['route-map', 'Use tinycharts. Show the morning round of a school bus, stop by stop, from the depot to the school. The bus never drives off with the door open, and it does not leave a stop before its time.'],
  aquarium: ['bands', 'Dùng tinycharts vẽ một ngày của bể cá cảnh nhiệt đới: nhiệt độ nước lúc nào lạnh quá, lúc nào vừa, lúc nào nóng quá, khi nào bật sưởi, khi nào bật quạt. Chữ trên hình bằng tiếng Việt.'],
  clinic: ['bubble-diagram', 'Use tinycharts. Show the rooms of a small vet clinic, how big each room is and which rooms connect. A cat goes from the front door to the operating room, then home.'],
  deploy: ['flowchart-tech', 'Use tinycharts. Show how a merged pull request gets to production: GitHub, build and tests, a Docker image in the registry, staging, an approval, a canary on Kubernetes, a PostgreSQL migration, Grafana alerts, and each way that it can fail and roll back.'],
};

// The session gets the commands of the skill, not all of bun: make, export
// and gif hold the files that it writes in a sandbox on macOS, and bun alone does not.
// Write and Edit are not here, so acceptEdits keeps them in the session's folder.
function allowed(dir) {
  const skill = path.resolve('tinycharts'), link = '.claude/skills/tinycharts';
  const commands = [link, path.join(dir, link), skill].flatMap(p => ['new', 'make', 'export', 'gif'].map(c => `Bash(bun ${p}/build/${c}.mjs:*)`));
  return ['Skill', 'Glob', 'Grep', `Read(/${skill}/**)`, `Read(/${path.join(dir, link)}/**)`, ...commands].join(',');
}

async function run(slugs, model) {
  for (const s of slugs) {
    const dir = path.join(DIR, s);
    if (fs.existsSync(dir)) { console.log(`${s}: .tmp/eval/${s} exists. Move it away to run this prompt again.`); continue; }
    // the skill of this repository, whatever the account has installed
    fs.mkdirSync(path.join(dir, '.claude/skills'), { recursive: true });
    fs.symlinkSync(path.resolve('tinycharts'), path.join(dir, '.claude/skills/tinycharts'));
    const log = fs.createWriteStream(path.join(dir, 'log.jsonl')), t0 = Date.now();
    // Bun runs the preload of a bunfig.toml in the current folder before the sandbox starts, and the session can write that file.
    const env = { ...process.env, TINYCHARTS_ONLY: dir, TINYCHARTS_SANDBOX: '', BUN_OPTIONS: `--config=/dev/null ${NO_ENV}` };
    const p = spawn('claude', ['-p', `${PROMPTS[s][1]} Write the files in the current folder.`, '--output-format', 'stream-json', '--verbose', '--permission-mode', 'acceptEdits',
      '--allowedTools', allowed(dir), ...(model ? ['--model', model] : [])], { cwd: dir, stdio: ['ignore', 'pipe', 'inherit'], env });
    for await (const line of readline.createInterface({ input: p.stdout })) log.write(`{"ms":${Date.now() - t0},"event":${line}}\n`);
    log.end();
    console.log(`${s}: ${Math.round((Date.now() - t0) / 1000)} s`);
  }
}

// What the session did: the template it took, and each run of make.
function readLog(dir) {
  const calls = new Map(), r = { template: '?', fails: 0, ok: null, tokens: 0, denied: 0, end: 0 };
  let drawn = false;
  for (const line of fs.readFileSync(path.join(dir, 'log.jsonl'), 'utf8').trim().split('\n')) {
    const { ms, event: e } = JSON.parse(line);
    r.end = ms;
    if (e.type === 'result') { r.tokens = e.usage?.output_tokens ?? 0; r.denied = e.permission_denials?.length ?? 0; }
    const parts = Array.isArray(e.message?.content) ? e.message.content : [];
    for (const c of parts) {
      // a make of the template before any change of the sheet says nothing
      if (c.type === 'tool_use' && /^(Write|Edit)$/.test(c.name) && /\.js$/.test(c.input.file_path)) drawn = true;
      if (c.type === 'tool_use' && c.name === 'Bash') {
        calls.set(c.id, c.input.command);
        r.template = c.input.command.match(/\bnew\.mjs\s+["']?([a-z-]+)/)?.[1] ?? r.template;
      }
      if (!drawn || c.type !== 'tool_result' || !/\bmake\.mjs\b/.test(calls.get(c.tool_use_id) ?? '')) continue;
      const said = typeof c.content === 'string' ? c.content : (c.content ?? []).map(x => x.text ?? '').join('\n');
      if (/^ok$/m.test(said)) r.ok ??= ms; else if (!said.includes('requires approval')) r.fails++;
    }
  }
  return r;
}

// The most of each thing in one state of a sheet, and the picture of the fullest state.
async function density(js) {
  const html = path.join(DIR, 'pages', `${path.basename(path.dirname(js))}-${path.basename(js, '.js')}.html`);
  await build({ files: [js], out: html });
  const page = await (await openPage(html, { bare: 1, audit: 1 })).ready(10000), most = { people: 0, animals: 0, words: 0, shapes: 0 };
  let full = null;
  for (const id of page.window.audit.states) {
    page.window.audit.goto(id);
    const n = q => page.document.querySelectorAll(q).length, now = { people: n('#art .person'), animals: n('#art .animal'), words: n('#art text'), shapes: n('#art path') };
    if (now.shapes > most.shapes) full = id;
    for (const k in most) most[k] = Math.max(most[k], now[k]);
  }
  page.window.audit.goto(full);
  const picture = await painter(page).paint();
  page.close();
  return { ...most, states: page.window.audit.states.length, picture };
}

// score runs the sheets that a session wrote, so it runs in the sandbox of make.
function holdScore() {
  const made = Object.keys(PROMPTS).filter(s => fs.existsSync(path.join(DIR, s, 'log.jsonl')));
  // not a link, because the sandbox would open its target
  const files = made.flatMap(s => ['.', ...fs.readdirSync(path.join(DIR, s), { recursive: true })].map(f => path.join(DIR, s, f)))
    .filter(f => { const l = fs.lstatSync(f, { throwIfNoEntry: false }); return l?.isFile() || l?.isDirectory(); });
  const sheets = files.filter(f => f.endsWith('.check.mjs')).map(f => f.replace('.check.mjs', '')), page = n => path.join(DIR, 'pages', n + '.html');
  sandbox({
    read: [path.resolve('scripts/eval.mjs'), ...files],
    write: [...made.flatMap(s => [page(s), path.join(DIR, s + '.png')]), ...sheets.flatMap(b => [b + '.json', page(`${path.basename(path.dirname(b))}-${path.basename(b)}`)]),
      ...made.map(s => page(`examples-${PROMPTS[s][0]}`))],
  });
}

async function score() {
  holdScore();
  fs.mkdirSync(path.join(DIR, 'pages'), { recursive: true });
  console.log('| Prompt | Template | Time to ok | Total time | `make` errors | Output tokens | Denied calls | `make` now | Uses LOGIC | States | People | Animals | Words | Shapes |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const [s, [type]] of Object.entries(PROMPTS)) {
    const dir = path.join(DIR, s);
    if (!fs.existsSync(path.join(dir, 'log.jsonl'))) continue;
    const log = readLog(dir), row = [s, log.template === type ? type : `${log.template} (expected ${type})`, log.ok === null ? 'never' : `${Math.round(log.ok / 1000)} s`, `${Math.round(log.end / 1000)} s`, log.fails, log.tokens, log.denied];
    const check = fs.readdirSync(dir, { recursive: true }).find(f => f.endsWith('.check.mjs') && !f.startsWith('.claude'));
    if (!check) { console.log(`| ${[...row, 'no sheet'].join(' | ')} |`); continue; }
    const js = path.join(dir, check.replace('.check.mjs', '.js')), src = fs.readFileSync(js, 'utf8');
    const made = spawnSync(process.execPath, ['tinycharts/build/make.mjs', js, '-o', path.join(DIR, 'pages', `${s}.html`)], { encoding: 'utf8' });
    row.push(made.status === 0 ? 'ok' : `${made.stdout.trim().split('\n').length} lines`, /^const LOGIC\b/m.test(src) && src.includes('ctx.fire(') ? 'yes' : 'no');
    const [is, was] = [await density(js), await density(path.join(EXAMPLES, `${type}.js`))];
    for (const k of ['states', 'people', 'animals', 'words', 'shapes']) row.push(`${is[k]} / ${was[k]}`);
    console.log(`| ${row.join(' | ')} |`);
    // the new sheet on the left, the example of the type on the right, for the eye
    const c = createCanvas(2 * 1400, 1400), g = c.getContext('2d');
    for (const [i, p] of [is.picture, was.picture].entries()) { const k = Math.min(1400 / p.width, 1400 / p.height); g.drawImage(p, i * 1400, 0, p.width * k, p.height * k); }
    fs.writeFileSync(path.join(DIR, `${s}.png`), c.encodeSync('png'));
  }
  console.log('\nEach count is the new sheet / the example. The pictures are .tmp/eval/<prompt>.png: the new sheet is on the left.');
}

const { values: { model }, positionals: [command, ...slugs] } = parseArgs({ allowPositionals: true, options: { model: { type: 'string' } } });
const bad = slugs.filter(s => !PROMPTS[s]);
if (bad.length || !['run', 'score'].includes(command)) { console.error(`Usage: eval.mjs run [${Object.keys(PROMPTS).join('|')}...] [--model <model>], or eval.mjs score`); process.exit(1); }
// The session writes code, and only the sandbox of macOS holds it.
if (process.platform !== 'darwin') { console.error('eval.mjs needs macOS: there is no sandbox on this system.'); process.exit(1); }
await (command === 'run' ? run(slugs.length ? slugs : Object.keys(PROMPTS), model) : score());
