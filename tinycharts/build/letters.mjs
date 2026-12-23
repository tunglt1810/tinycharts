// Sheet lettering outside a browser: how wide a <text> is, and where each of
// its letters goes. The rules come from shell/style.css, as on the page.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { FONTS } from './build.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const f of FONTS) GlobalFonts.registerFromPath(path.join(ROOT, 'fonts', f.file), f.fam);

// Skia has no font-size-adjust. These are what Chrome scales each font by at
// font-size-adjust .5, measured on a line of text.
const ADJUST = { Gaegu: 1.35498, 'DM Sans': 0.99206, 'Playpen Sans': 0.91575, Helvetica: 0.956 };
const PROBE = 100;
const pen = createCanvas(1, 1).getContext('2d');
const widths = new Map();
function widthOf(s, fam) {
  const key = fam + '\n' + s;
  if (!widths.has(key)) { pen.font = `${PROBE}px "${fam}"`; widths.set(key, pen.measureText(s).width / PROBE); }
  return widths.get(key);
}
const metrics = fam => { pen.font = `${PROBE}px "${fam}"`; const m = pen.measureText('x'); return [m.fontBoundingBoxAscent / PROBE, m.fontBoundingBoxDescent / PROBE]; };
// A letter that a font lacks comes from the system font, whatever the family.
// A letter with two accents (ồ, ế) measures as if the Latin fonts had it, but
// Skia does not put the accents together when it reads SVG.
const LATIN = new Set(FONTS.filter(f => !f.viet).map(f => f.fam));
const lacks = (ch, fam) => ch.trim() && (widthOf(ch, fam) === widthOf(ch, 'no such font') || (LATIN.has(fam) && ch.normalize('NFD').length > 2));

// The shell's own style: its first <style> holds only the font files.
export const styleOf = document => document.querySelectorAll('head style')[1].textContent;
// The fonts that macOS Chrome picks for the generic names.
const GENERIC = { serif: 'Times', 'sans-serif': 'Helvetica' };
const known = new WeakMap();
// The lettering rules of a page, by class, each with its font stack.
function rulesOf(document) {
  if (!known.has(document)) {
    const css = styleOf(document), props = body => Object.fromEntries(body.split(';').filter(s => s.includes(':')).map(s => s.split(':').map(x => x.trim())));
    const vars = props(css.match(/:root \{([^}]*)\}/)[1]);
    known.set(document, [...css.matchAll(/^text\.(\w+) \{([^}]*)\}/gm)].map(([, cls, body]) => {
      const rule = props(body), family = vars[rule['font-family']?.slice(4, -1)];
      return [cls, family ? { ...rule, stack: family.split(',').map(f => f.trim().replaceAll('"', '')).map(f => GENERIC[f] || f) } : rule];
    }));
  }
  return known.get(document);
}

// An emoji can be several code points that belong together.
const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });
const num = (el, name, or = 0) => { const v = parseFloat(el.getAttribute(name)); return Number.isNaN(v) ? or : v; };

// The letters of a <text>, as {ch, x, fam, size}, with its baseline
// and the box that getBBox gives in Chrome.
export function layout(el) {
  const cls = (el.getAttribute('class') || '').split(/\s+/), rule = Object.assign({}, ...rulesOf(el.ownerDocument).filter(([c]) => cls.includes(c)).map(r => r[1]));
  const stack = rule.stack || ['Times'], main = stack[0], adjust = !!rule['font-size-adjust'];
  const size = num(el, 'font-size', 16), gap = parseFloat(rule['letter-spacing'] ?? el.getAttribute('letter-spacing') ?? 0) || 0;
  let s = el.textContent.replace(/\s+/g, ' ').trim();
  if (rule['text-transform'] === 'uppercase') s = s.toUpperCase();
  const scale = fam => size * (adjust ? ADJUST[fam] ?? 1 : 1);
  const letters = [];
  let w = 0, prev = null;
  for (const { segment: ch } of graphemes.segment(s.normalize('NFC'))) {
    const fam = stack.find(f => !lacks(ch, f)) || stack.at(-1), k = scale(fam);
    if (prev && prev.fam === fam) w += (widthOf(prev.ch + ch, fam) - widthOf(prev.ch, fam) - widthOf(ch, fam)) * k;
    prev = { ch, x: w, fam, size: k };
    letters.push(prev);
    w += widthOf(ch, fam) * k + gap;
  }
  const anchor = el.getAttribute('text-anchor'), x = num(el, 'x') - (anchor === 'end' ? w : anchor === 'middle' ? w / 2 : 0), y = num(el, 'y');
  for (const l of letters) l.x += x;
  const [up, down] = metrics(main).map(v => v * scale(main));
  return { letters, y, box: letters.length ? [x, y - up, x + w, y + down] : null };
}
