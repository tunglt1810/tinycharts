// Paints a page from page.mjs with Skia: the sheet as it looks at this moment
// of the page's clock, with its moves and its CSS animations.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { around, esc, isHidden, matrixOf, parseTransform, tagOf } from './page.mjs';
import { layout } from './letters.mjs';

const NAMED = { linear: null, ease: [0.25, 0.1, 0.25, 1], 'ease-in': [0.42, 0, 1, 1], 'ease-out': [0, 0, 0.58, 1], 'ease-in-out': [0.42, 0, 0.58, 1] };
function ease(name, k) {
  const c = name in NAMED ? NAMED[name] : (name.match(/-?[\d.]+/g) || []).map(Number);
  if (!c || k <= 0 || k >= 1) return k;
  const at = (a, b, t) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3;
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) { const t = (lo + hi) / 2; if (at(c[0], c[2], t) < k) lo = t; else hi = t; }
  return at(c[1], c[3], lo);
}

// "none" stands for the same functions with nothing done.
const idle = fns => fns.map(([n, v]) => [n, v.map(() => (n === 'scale' ? 1 : 0))]);
function blend(a, b, k) {
  let x = parseTransform(a), y = parseTransform(b);
  if (!x.length) x = idle(y);
  if (!y.length) y = idle(x);
  return x.map(([n, v], i) => [n, v.map((p, j) => p + ((y[i][1][j] ?? p) - p) * k)]);
}

// One property of a list of keyframes at progress k. A frame that leaves the
// property out takes the element's own value.
function sample(frames, prop, k, own, easing = 'linear') {
  const at = frames.map((f, i) => ({ o: f.offset ?? i / (frames.length - 1), v: f[prop] ?? own }));
  let i = 0;
  while (i < at.length - 2 && k >= at[i + 1].o) i++;
  const a = at[i], b = at[i + 1], u = ease(easing, Math.min(1, Math.max(0, (k - a.o) / ((b.o - a.o) || 1))));
  return prop === 'opacity' ? +a.v + (+b.v - +a.v) * u : blend(a.v, b.v, u);
}

// The two animations of the now marks in shell/style.css.
const POP = { ms: 340, easing: 'cubic-bezier(.2,0,0,1)', props: ['opacity', 'transform'], frames: [{ offset: 0, opacity: 0, transform: 'translateY(-10px)' }, { offset: 0.7, opacity: 1, transform: 'translateY(1.5px)' }, { offset: 1, opacity: 1, transform: 'none' }] };
const FADE = { ms: 340, easing: 'ease-out', props: ['opacity'], frames: [{ opacity: 0 }, {}] };

// Skia does not join the code points of an emoji when it reads SVG, but its
// canvas does: such a letter goes in as a picture, drawn at 4 times its size.
function stamp({ ch, x, fam, size }, y, fill) {
  const side = Math.ceil(size * 2), c = createCanvas(side * 4, side * 4), g = c.getContext('2d');
  g.scale(4, 4); g.font = `${size}px "${fam}"`; g.fillStyle = fill;
  g.fillText(ch, 0, size * 1.4);
  return `<image x="${x.toFixed(2)}" y="${(y - size * 1.4).toFixed(2)}" width="${side}" height="${side}" xlink:href="${c.toDataURL('image/png')}"/>`;
}

// The style properties that lookOf works out, or that a picture has no use for.
const LOOK = /^(opacity|transform|transform-box|transform-origin|transition|display|cursor)$/;

export function painter(page) {
  const popped = new WeakMap(), slides = new WeakMap();
  const sheet = page.document.getElementById('sheet'), still = page.document.body.classList.contains('bare');

  function lookOf(el, style, moves, pop) {
    const css = style ? el.style : null;
    const look = { opacity: css && css.opacity !== '' && css.opacity !== undefined ? +css.opacity : null, transform: css && css.transform ? parseTransform(css.transform) : null };
    if (css && css.transition && css.transition !== 'none') {
      const [, s, easing] = css.transition.match(/^transform ([\d.]+)s (.*)$/) || [];
      const to = css.transform || 'none', was = slides.get(el);
      if (!was) slides.set(el, { from: to, to, t0: -Infinity });
      else if (was.to !== to) slides.set(el, { from: was.to, to, t0: page.now });
      const { from, t0 } = slides.get(el), k = (page.now - t0) / (s * 1000);
      if (k < 1) look.transform = blend(from, to, ease(easing, k));
    } else if (css) slides.set(el, { from: css.transform || 'none', to: css.transform || 'none', t0: -Infinity });
    const own = { opacity: look.opacity ?? +(el.getAttribute('opacity') ?? 1), transform: (css && css.transform) || el.getAttribute('transform') || 'none' };
    if (pop) {
      if (!popped.has(el)) popped.set(el, page.now);
      const k = (page.now - popped.get(el)) / pop.ms;
      if (k < 1) for (const p of pop.props) look[p] = sample(pop.frames, p, k, own[p], pop.easing);
    }
    for (const a of moves || []) {
      const t = page.now - a.start - a.delay, before = a.fill === 'backwards' || a.fill === 'both';
      if (t < 0 && !before) continue;
      const k = ease(a.easing, Math.min(1, Math.max(0, t / a.duration)));
      for (const p of ['opacity', 'transform']) if (a.frames.some(f => p in f)) look[p] = sample(a.frames, p, k, own[p]);
    }
    return look;
  }

  // The sheet as SVG that Skia can read: every letter in its place, and the
  // CSS of this moment as plain attributes.
  function svg(width) {
    const moves = new Map(), out = [];
    for (const a of page.anims) moves.set(a.el, [...(moves.get(a.el) || []), a]);
    // off: inside a state group that is not lit; pop: inside marks that drop in
    const walk = (el, off, state, marks) => {
      if (el.nodeType !== 1) return;
      const cls = el.getAttribute('class') || '', has = c => cls.includes(c) && el.classList.contains(c);
      // Marks that go dark drop in again the next time.
      if (off && has('on')) { for (const c of el.children) popped.delete(c); return; }
      if (isHidden(el)) return;
      const style = el.getAttribute('style');
      const css = style ? style.split(';').map(d => d.split(/:(.*)/s).map(v => v?.trim())).filter(([k, v]) => v && !LOOK.test(k)) : [];
      if (el.hasAttribute('data-state')) { off = off || !has('lit'); state = state || (has('lit') && has('pop')); }
      const pop = marks && !still ? (has('flat-in') ? FADE : POP) : null;
      if (!pop) popped.delete(el);
      const look = style || pop || moves.has(el) ? lookOf(el, style, moves.get(el), pop) : null;
      const tag = tagOf(el), text = tag === 'text';
      let at = '';
      for (const { name, value } of el.attributes) {
        if (name === 'class' || name === 'style' || name.startsWith('data-') || css.some(([k]) => k === name)) continue;
        if (look && (name === 'transform' || (name === 'opacity' && look.opacity !== null))) continue;
        if (text && /^(x|y|font-size|letter-spacing|text-anchor)$/.test(name)) continue;
        at += ` ${name}="${esc(value)}"`;
      }
      for (const [k, v] of css) at += ` ${k}="${esc(v)}"`;
      if (look) {
        const m = around(el, matrixOf(look.transform || parseTransform(el.getAttribute('transform'))));
        at += ` transform="matrix(${m.map(v => +v.toFixed(5)).join(' ')})"`;
        if (look.opacity !== null) at += ` opacity="${look.opacity}"`;
      }
      if (text) {
        const { letters, y } = layout(el);
        const word = letters.map(l => ([...l.ch].length > 1 ? stamp(l, y, el.getAttribute('fill') || '#000') : l.ch === ' ' ? '' : `<text x="${l.x.toFixed(2)}" y="${y}" font-family="${l.fam}" font-size="${l.size.toFixed(3)}">${esc(l.ch)}</text>`)).join('');
        // Skia does not know paint-order: the fill goes on again, over the outline.
        out.push(`<g${at}>${word}${/ paint-order="stroke/.test(at) ? `<g stroke="none">${word}</g>` : ''}</g>`);
        return;
      }
      out.push(`<${tag}${at}>`);
      const inside = state && has('on');
      for (const c of el.childNodes) walk(c, off, state, inside);
      out.push(`</${tag}>`);
    };
    const [, , w, h] = sheet.getAttribute('viewBox').split(' ').map(Number), W = width || w, H = Math.round(W * h / w);
    out.push(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${w} ${h}" width="${W}" height="${H}">`);
    for (const c of sheet.childNodes) walk(c, false, false, false);
    out.push('</svg>');
    return { text: out.join(''), W, H };
  }

  let last = null;
  return {
    // The sheet on a canvas, width pixels wide; the same canvas again when
    // nothing has moved since the last call.
    async paint(width) {
      const { text, W, H } = svg(width);
      if (last?.text !== text) {
        const canvas = createCanvas(W, H);
        canvas.getContext('2d').drawImage(await loadImage(Buffer.from(text)), 0, 0, W, H);
        last = { text, canvas };
      }
      return last.canvas;
    },
  };
}
