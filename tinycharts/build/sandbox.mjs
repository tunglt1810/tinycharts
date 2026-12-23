// A page and a rule check are code, and make, export and gif run that code. On
// macOS each command starts itself again in a system sandbox, so a page from a
// stranger cannot read the user's files, write elsewhere, start a program or
// use the network.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Bun stops without a word when it may not read the .env of the folder.
export const NO_ENV = '--env-file=/dev/null';
const SKILL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), ROOT = path.join(SKILL, '..');
// The sandbox sees through symlinks, so it needs real paths; the file itself
// may not exist yet.
const real = f => (fs.existsSync(f) ? fs.realpathSync(f) : place(f));
// Not the target of a link: a stranger's folder may hold a link to a file of the
// user under a name that make writes.
const place = f => path.join(real(path.dirname(path.resolve(f))), path.basename(f));
const filters = (kind, files, at = real) => files.map(f => `(${kind} ${JSON.stringify(at(f))})`).join(' ');

// TINYCHARTS_ONLY: a folder that the commands must keep to. scripts/eval.mjs
// sets it for a session that nobody watches.
export function keepInside(files) {
  const only = process.env.TINYCHARTS_ONLY && real(process.env.TINYCHARTS_ONLY);
  if (only) for (const f of files) {
    if (!(real(f) + path.sep).startsWith(only + path.sep)) throw new Error(`${f} is outside ${only}`);
    // real() cannot follow a link to a file that does not exist yet, but a write can.
    if (fs.lstatSync(f, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error(`${f} is a link. Give the file itself.`);
  }
}

// read, write: the files the command needs. pictures: a folder that gets only
// .svg and .png files. run: the programs it starts.
export function sandbox({ read, write = [], pictures = null, run = [] }) {
  try {
    keepInside([...read.filter(f => !real(f).startsWith(real(SKILL) + path.sep)), ...write, pictures].filter(Boolean));
    if (!process.env.TINYCHARTS_SANDBOX) for (const f of read) if (fs.lstatSync(f, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error(`${f} is a link. Give the file itself.`);
  } catch (e) { console.error(e.message); process.exit(1); }
  if (process.env.TINYCHARTS_SANDBOX) return;
  if (process.platform !== 'darwin') {
    console.error('warning: no sandbox on this system. The scripts of the page run with your rights, so use only pages that you trust.');
    return;
  }
  for (const d of [...write.map(f => path.dirname(path.resolve(f))), pictures].filter(Boolean)) fs.mkdirSync(d, { recursive: true });
  // Bun lists the folder of a script before it runs it, and reads these two
  // files. It finds the current folder only when it may list that too.
  const programs = [process.execPath, ...run], folders = [process.cwd(), ...read.filter(f => f.endsWith('.mjs')).map(f => path.dirname(path.resolve(f)))];
  const config = folders.flatMap(d => ['package.json', 'tsconfig.json'].map(f => path.join(d, f)));
  const profile = `(version 1)
(deny default)
(allow process-fork) (allow signal (target same-sandbox)) (allow sysctl-read)
(allow process-exec ${filters('literal', programs)})
(allow file-read*)
(deny file-read-data (subpath "/Users") (subpath "/Volumes") (subpath "/private/tmp") (subpath "/private/var/folders"))
(allow file-read-data ${filters('subpath', [SKILL, path.join(ROOT, 'node_modules')])} ${filters('literal', [ROOT, path.join(ROOT, 'package.json'), ...folders, ...programs])} ${filters('literal', [...config, ...read, ...write], place)})
(allow file-write* (literal "/dev/null") ${write.map(f => `(literal ${JSON.stringify(place(f))})`).join(' ')} ${pictures ? `(require-all (subpath ${JSON.stringify(real(pictures))}) (regex #"\\.(svg|png)$"))` : ''})`;
  // The environment often holds keys, so it stays outside.
  const r = spawnSync('/usr/bin/sandbox-exec', ['-p', profile, real(process.execPath), NO_ENV, ...process.argv.slice(1)], { stdio: 'inherit', env: { PATH: process.env.PATH, HOME: process.env.HOME, TINYCHARTS_SANDBOX: 'on' } });
  process.exit(r.status ?? 1);
}
