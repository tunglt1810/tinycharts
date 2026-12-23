// Record a sheet's Play all as an animated GIF.
// bun tinycharts/build/gif.mjs out.html [--sheet <key>] [--width 560] [--fps 10] [--max 180] -o out.gif
// Needs ffmpeg. The page runs on a virtual clock, so every frame is on time
// however long it takes to paint.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { openPage } from './page.mjs';
import { painter } from './paint.mjs';
import { sandbox } from './sandbox.mjs';

function parse(args) {
  const { values: v, positionals: [html] } = parseArgs({ args, allowPositionals: true, options: {
    sheet: { type: 'string' }, width: { type: 'string', default: '560' }, fps: { type: 'string', default: '10' }, max: { type: 'string', default: '180' }, o: { type: 'string', short: 'o' },
  } });
  if (!html || !v.o) throw new Error('Usage: gif.mjs out.html [--sheet <key>] [--width 560] [--fps 10] [--max 180] -o out.gif');
  return { html, sheet: v.sheet || null, width: +v.width, fps: +v.fps, max: +v.max, out: v.o };
}

export async function recordGif(o) {
  const step = 1000 / o.fps, page = await openPage(o.html, { sheet: o.sheet, gif: 1 }, { frame: step / Math.ceil(step / 40) });
  // The GIF takes its name only once it is whole.
  const out = path.resolve(o.out), part = out + '.part';
  let ff = null;
  try {
    await page.ready(15000);
    const { paint } = painter(page), body = page.document.body;
    // Twice the size, for ffmpeg to scale down: the pen lines stay smooth.
    const first = await paint(o.width * 2);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${first.width}x${first.height}`, '-r', String(o.fps), '-i', '-',
      '-vf', `scale=${o.width}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`,
      '-loop', '0', '-f', 'gif', part], { stdio: ['pipe', 'inherit', 'pipe'] });
    // ffmpeg 9 says this about every pipe from Bun, though each frame arrives whole.
    ff.stderr.on('data', d => { const s = String(d).replace(/^Truncating packet of size.*\n/gm, ''); if (s) process.stderr.write(s); });
    const ended = new Promise((ok, no) => {
      ff.on('error', () => no(new Error('gif: ffmpeg not found. Install it, for example: brew install ffmpeg')));
      ff.on('close', code => (code === 0 ? ok() : no(new Error(`gif: ffmpeg exited with ${code}`))));
    });
    // The write callback reports a broken pipe; the exit code says why.
    ff.stdin.on('error', () => {});
    ended.catch(() => {});
    let canvas = null, pixels = null;
    const record = async ms => {
      for (let t = 0; t < ms - 1e-6; t += step) {
        if (ff.exitCode !== null) { await ended; throw new Error('gif: ffmpeg stopped before the end'); }
        const c = await paint(o.width * 2);
        if (c !== canvas) { canvas = c; pixels = c.data(); }
        await Promise.race([new Promise(r => ff.stdin.write(pixels, r)), ended]);
        await page.run(step);
        if (page.error) throw new Error(`gif: ${page.error}`);
      }
    };
    await record(600);
    page.document.querySelector('#actions button.run').click();
    const t0 = page.now;
    while (body.dataset.played !== '1') {
      if (page.now - t0 > o.max * 1000) { console.warn(`gif: stopped at ${o.max} s before the story ended`); break; }
      await record(step);
    }
    await record(1000);
    ff.stdin.end();
    await ended;
    fs.renameSync(part, out);
    return o.out;
  } finally {
    if (ff && ff.exitCode === null) ff.kill('SIGKILL');
    fs.rmSync(part, { force: true });
    page.close();
  }
}

if (import.meta.main) {
  try {
    const o = parse(process.argv.slice(2));
    sandbox({ read: [o.html], write: [o.out, o.out + '.part'], run: [Bun.which('ffmpeg')].filter(Boolean) });
    console.log(await recordGif(o));
  }
  catch (e) { console.error(e.message); process.exit(1); }
}
