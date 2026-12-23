// Export a sheet as SVG and PNG files, for one state or the whole story.
// bun tinycharts/build/export.mjs out.html [--sheet <key>] [--state <id> | --story] [--svg] [--png] -o <dir>
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { openPage } from './page.mjs';
import { painter } from './paint.mjs';
import { styleOf } from './letters.mjs';
import { FONTS, fontFace } from './build.mjs';
import { sandbox } from './sandbox.mjs';

function parse(args) {
  const { values: v, positionals: [html] } = parseArgs({ args, allowPositionals: true, options: {
    sheet: { type: 'string' }, state: { type: 'string' }, story: { type: 'boolean' }, svg: { type: 'boolean' }, png: { type: 'boolean' }, o: { type: 'string', short: 'o' },
  } });
  if (!html || !v.o) throw new Error('Usage: export.mjs out.html [--sheet <key>] [--state <id> | --story] [--svg] [--png] -o <dir>');
  if (v.state && v.story) throw new Error('Use --state or --story, not both.');
  const both = !v.svg && !v.png;
  return { html, sheet: v.sheet || null, state: v.state || null, story: !!v.story, svg: both || !!v.svg, png: both || !!v.png, out: v.o };
}

async function ready(html, hash) {
  try { return await (await openPage(html, { ...hash, bare: 1, export: 1 })).ready(10000); } catch (e) { throw new Error(`export: sheet not ready after 10 s: ${e.message}`); }
}

// An SVG viewer has no page CSS, so the sheet lettering rules of
// shell/style.css go in, with its font variables filled in.
function withFonts(page) {
  const svg = page.text('svgout'), css = styleOf(page.document);
  const vars = Object.fromEntries([...css.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]));
  const text = css.match(/^text\.[^\n]*$/gm).join('').replace(/var\((--[\w-]+)\)/g, (_, k) => vars[k]);
  const faces = FONTS.filter(f => f.cls && css.includes(f.fam) && new RegExp(`class="[^"]*\\b(${f.cls})\\b`).test(svg)).map(fontFace);
  return svg.replace(/^(<svg[^>]*>)/, `$1<style>${faces.join('')}${text}</style>`);
}

export async function exportSheet(o) {
  const first = await ready(o.html, { sheet: o.sheet, state: o.state });
  const key = o.sheet || first.document.body.dataset.sheet;
  const story = JSON.parse(first.document.body.dataset.story || '[]');
  const jobs = o.story ? story.map((id, i) => [id, `${key}-${String(i + 1).padStart(2, '0')}-${id}`])
    : [[o.state, o.state ? `${key}-${o.state}` : key]];
  fs.mkdirSync(o.out, { recursive: true });
  const files = [];
  for (const [id, name] of jobs) {
    const page = o.story ? await ready(o.html, { sheet: o.sheet, state: id }) : first;
    if (o.svg) {
      fs.writeFileSync(path.join(o.out, name + '.svg'), withFonts(page));
      files.push(name + '.svg');
    }
    if (o.png) {
      fs.writeFileSync(path.join(o.out, name + '.png'), (await painter(page).paint()).encodeSync('png'));
      files.push(name + '.png');
    }
    page.close();
  }
  first.close();
  return files;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const o = parse(process.argv.slice(2));
  sandbox({ read: [o.html], pictures: o.out });
  exportSheet(o).then(f => f.forEach(x => console.log(x)), e => { console.error(e.message); process.exit(1); });
}
