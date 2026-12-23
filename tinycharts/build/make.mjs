// One command from sheet to checked page: run each sheet's rule check, build
// the page with its logic panel, then audit every state.
// bun tinycharts/build/make.mjs a.js [b.js ...] -o out.html [--png dir] [--theme theme.json] [--log log.jsonl]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';
import { openPage } from './page.mjs';
import { audit } from './audit.mjs';
import { readLog } from './replay.mjs';
import { sheetOf } from './check-lib.mjs';
import { parseMmd } from './mmd.mjs';
import { exportSheet } from './export.mjs';
import { sandbox, NO_ENV } from './sandbox.mjs';

function parse(args) {
  const { values: v, positionals: files } = parseArgs({ args, allowPositionals: true, options: { o: { type: 'string', short: 'o' }, png: { type: 'string' }, theme: { type: 'string' }, log: { type: 'string' } } });
  if (!files.length || !v.o) throw new Error('Usage: make.mjs a.js [b.js ...] -o out.html [--png dir] [--theme theme.json] [--log log.jsonl]');
  return { files, out: v.o, png: v.png || null, theme: v.theme || null, log: v.log || null };
}

// The problems with each sheet, as lines to print; none means the page is good.
export async function make({ files, out, png = null, theme = null, log = null }) {
  const lines = [];
  for (const f of files) {
    const base = f.replace(/\.js$/, ''), key = path.basename(base);
    const r = spawnSync(process.execPath, [NO_ENV, base + '.check.mjs'], { encoding: 'utf8' });
    if (r.status !== 0) {
      const said = (r.stderr || r.stdout).trim().split('\n');
      lines.push(`${key}: check failed: ${said.find(l => /^(\w*Error|error): /.test(l)) || said.pop()}`);
      continue;
    }
    const res = JSON.parse(fs.readFileSync(base + '.json', 'utf8'));
    if (!/All \d+ rules hold\./.test(res.checked)) for (const x of res.rules.filter(x => /^Breaks/.test(x.path))) lines.push(`${key}: rule "${x.rule}": ${x.path}`);
  }
  if (lines.length) return lines;
  let replayed = null;
  if (log) {
    if (files.length > 1) throw new Error('--log needs one sheet');
    const { LOG } = sheetOf(files[0], "LOG: typeof LOG === 'undefined' ? null : LOG");
    if (!LOG) throw new Error(`${path.basename(files[0], '.js')}: --log needs a LOG in the sheet`);
    replayed = { lines: readLog(fs.readFileSync(log, 'utf8'), LOG), events: LOG.events };
  }
  await build({ files, out, logic: true, theme, log: replayed });
  for (const f of files) {
    const base = f.replace(/\.js$/, ''), key = path.basename(base);
    // Virtual time plays minutes of moves in seconds.
    let page;
    try {
      page = await openPage(out, { sheet: key, audit: 1 }, { frame: 500 });
      await page.ready(10000);
      lines.push(...(await audit(page)).map(l => `${key}: ${l}`));
      const said = page.window.audit.replayed, no = said?.filter(s => !s.ok), odd = said?.filter(s => s.unknown);
      if (said) console.log([`note: log: ${said.length} lines, ${said.length - no.length - odd.length} allowed, ${no.length} refused, ${odd.length} not in the map`,
        ...no.map(s => `  ${s.clock} ${s.name}: ${s.why}`), ...new Set(odd.map(s => `  not in the map: ${s.name}`))].join('\n'));
    } catch (e) { lines.push(`${key}: ${e.message}`); continue; } finally { page?.close(); }
    const marked = new Set([...page.document.querySelectorAll('[data-state]')].map(el => el.dataset.state));
    const { states } = parseMmd(fs.readFileSync(base + '.mmd', 'utf8'), path.basename(base + '.mmd'));
    const parents = new Set(states.map(s => s.parent).filter(Boolean));
    for (const s of states) if (s.kind !== 'choice' && !parents.has(s.id) && !marked.has(s.id)) lines.push(`${key}: no mark for state "${s.id}"`);
  }
  if (!lines.length && png) for (const f of files) await exportSheet({ html: out, sheet: path.basename(f, '.js'), state: null, story: true, svg: false, png: true, out: png });
  return lines;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const o = parse(process.argv.slice(2)), bases = o.files.map(f => f.replace(/\.js$/, ''));
  sandbox({
    read: [...o.files, ...bases.flatMap(b => [b + '.mmd', b + '.check.mjs']), ...[o.theme, o.log].filter(Boolean)],
    write: [o.out, ...bases.map(b => b + '.json')], pictures: o.png,
  });
  make(o).then(lines => {
    for (const l of lines) console.log(l);
    if (lines.length) process.exit(1);
    console.log('ok');
  }, e => { console.error(e.message); process.exit(2); });
}
