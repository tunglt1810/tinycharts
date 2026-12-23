// Opens a built page without a browser: the page's own scripts run on a light
// DOM, on a virtual clock. It holds only the browser features that the shell,
// the kit and the sheets use.
import fs from 'node:fs';
import { parseHTML } from 'linkedom';
import { createCanvas, DOMMatrix, DOMPoint, Path2D } from '@napi-rs/canvas';
import { FONTS } from './build.mjs';
import { layout } from './letters.mjs';

// ---- matrices, as [a, b, c, d, e, f]
const ONE = [1, 0, 0, 1, 0, 0];
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const move = (x, y) => [1, 0, 0, 1, x, y];

// An SVG or a CSS transform, as [name, numbers] for each function.
export const parseTransform = s => (!s || s === 'none' ? [] : [...s.matchAll(/(\w+)\(([^)]*)\)/g)].map(m => [m[1], m[2].split(/[\s,]+/).filter(Boolean).map(parseFloat)]));
export function matrixOf(fns) {
  let m = ONE;
  for (const [name, [a = 0, b, c, d, e, f]] of fns) {
    if (name === 'translate') m = mul(m, move(a, b || 0));
    else if (name === 'translateX') m = mul(m, move(a, 0));
    else if (name === 'translateY') m = mul(m, move(0, a));
    else if (name === 'scale') m = mul(m, [a, 0, 0, b ?? a, 0, 0]);
    else if (name === 'rotate') { const t = a * Math.PI / 180, r = [Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0]; m = b === undefined ? mul(m, r) : mul(mul(mul(m, move(b, c)), r), move(-b, -c)); }
    else if (name === 'skewX') m = mul(m, [1, 0, Math.tan(a * Math.PI / 180), 1, 0, 0]);
    else if (name === 'skewY') m = mul(m, [1, Math.tan(a * Math.PI / 180), 0, 1, 0, 0]);
    else if (name === 'matrix') m = mul(m, [a, b, c, d, e, f]);
    else throw new Error(`page: transform ${name}() is not supported`);
  }
  return m;
}
const attrMatrix = el => (el.hasAttribute('transform') ? matrixOf(parseTransform(el.getAttribute('transform'))) : ONE);

// ---- boxes, as [x0, y0, x1, y1] or null
const num = (el, name) => parseFloat(el.getAttribute(name)) || 0;
const join = (a, b) => (!a ? b : !b ? a : [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
function through(m, b) {
  if (!b) return null;
  const p = [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
const UNDRAWN = new Set(['defs', 'clippath', 'mask', 'pattern', 'filter', 'symbol', 'style', 'title', 'lineargradient', 'radialgradient']);
// The marks inside a state group show only while that state is lit.
const isDark = el => { const on = el.closest('.on'); return !!on && !!on.closest('[data-state]:not(.lit)'); };
export const isHidden = el => el.getAttribute('display') === 'none' || /(^|[;\s])display:\s*none/.test(el.getAttribute('style') || '');
export function isOff(el) {
  for (let p = el; p && p.localName !== 'svg'; p = p.parentElement) if (isHidden(p)) return true;
  return isDark(el);
}
// The outline of a shape, before its transform.
export function shapePath(el) {
  const n = name => num(el, name), tag = el.localName;
  if (tag === 'path') return new Path2D(el.getAttribute('d') || '');
  if (tag === 'polyline' || tag === 'polygon') return new Path2D(`M${el.getAttribute('points') || '0 0'}${tag === 'polygon' ? 'Z' : ''}`);
  const p = new Path2D();
  if (tag === 'line') { p.moveTo(n('x1'), n('y1')); p.lineTo(n('x2'), n('y2')); }
  if (tag === 'rect' || tag === 'image') p.rect(n('x'), n('y'), n('width'), n('height'));
  if (tag === 'circle') p.ellipse(n('cx'), n('cy'), n('r'), n('r'), 0, 0, 2 * Math.PI);
  if (tag === 'ellipse') p.ellipse(n('cx'), n('cy'), n('rx'), n('ry'), 0, 0, 2 * Math.PI);
  return p;
}
const SHAPES = new Set(['path', 'polyline', 'polygon', 'line', 'rect', 'image', 'circle', 'ellipse']);

function boxOf(el) {
  const tag = el.localName.toLowerCase();
  if (UNDRAWN.has(tag)) return null;
  if (tag === 'text') return layout(el).box;
  if (SHAPES.has(tag)) return shapePath(el).computeTightBounds();
  if (tag === 'use') {
    const t = el.ownerDocument.getElementById((el.getAttribute('href') || el.getAttribute('xlink:href') || '').slice(1));
    return t ? through(mul(move(num(el, 'x'), num(el, 'y')), attrMatrix(t)), t.localName.toLowerCase() === 'symbol' ? kids(t) : boxOf(t)) : null;
  }
  return kids(el);
}
function kids(el) {
  let b = null;
  for (const c of el.children) if (!isHidden(c) && !(c.classList.contains('on') && isDark(c))) b = join(b, through(attrMatrix(c), boxOf(c)));
  return b;
}
const rect = b => { const [x0, y0, x1, y1] = b || [0, 0, 0, 0]; return { x: x0, y: y0, width: x1 - x0, height: y1 - y0, left: x0, top: y0, right: x1, bottom: y1 }; };
export const bbox = el => rect(isOff(el) ? null : boxOf(el));

// Sheet pixels stand in for screen pixels, so the camera's view box is left out.
export function ctm(el) {
  let m = ONE;
  for (let p = el; p && p.localName !== 'svg'; p = p.parentElement) m = mul(cssMatrix(p) || attrMatrix(p), m);
  return m;
}
function cssMatrix(el) {
  const t = (el.getAttribute('style') || '').includes('transform') && el.style.transform;
  return t ? around(el, matrixOf(parseTransform(t))) : null;
}
// A transform turns about the view box corner, or about a point of the
// element's own box when the style says fill-box.
export function around(el, m) {
  if (!(el.getAttribute('style') || '').includes('fill-box')) return m;
  const b = bbox(el), [ox, oy = 'center'] = (el.style.transformOrigin || '0 0').split(' ');
  const at = (o, from, len) => from + (o === 'center' ? 0.5 : parseFloat(o) / 100) * len;
  const x = at(ox, b.x, b.width), y = at(oy, b.y, b.height);
  return mul(mul(move(x, y), m), move(-x, -y));
}

// A path as lists of points, its curves cut into short lines.
export function polylines(path) {
  const lines = [];
  let pts = null, x = 0, y = 0;
  const to = (a, b) => { pts.push([a, b]); x = a; y = b; };
  // toSVGString writes every path with absolute commands
  for (const [, c, args] of path.toSVGString().matchAll(/([A-Z])([^A-Z]*)/g)) {
    const p = (args.match(/-?[\d.]+(?:e-?\d+)?/g) || []).map(Number), x0 = x, y0 = y;
    if (c === 'M') { lines.push(pts = []); to(...p); } else if (c === 'L') to(...p); else if (c === 'H') to(p[0], y); else if (c === 'V') to(x, p[0]); else if (c === 'Z') to(...pts[0]);
    else for (let i = 1; i <= 24; i++) {
      const t = i / 24, u = 1 - t;
      if (c === 'Q') to(u * u * x0 + 2 * u * t * p[0] + t * t * p[2], u * u * y0 + 2 * u * t * p[1] + t * t * p[3]);
      else to(u ** 3 * x0 + 3 * u * u * t * p[0] + 3 * u * t * t * p[2] + t ** 3 * p[4], u ** 3 * y0 + 3 * u * u * t * p[1] + 3 * u * t * t * p[3] + t ** 3 * p[5]);
    }
  }
  return lines;
}
const pathLength = el => polylines(shapePath(el)).flatMap(l => l.slice(1).map((p, i) => Math.hypot(p[0] - l[i][0], p[1] - l[i][1]))).reduce((a, b) => a + b, 0);

// ---- writing the DOM out. The HTML parser puts SVG names in lower case.
const CAMEL = Object.fromEntries(['clipPath', 'linearGradient', 'radialGradient', 'textPath', 'feColorMatrix', 'feBlend', 'feComposite', 'feFlood', 'feGaussianBlur', 'feMerge', 'feMergeNode', 'feOffset', 'feTurbulence', 'feDisplacementMap', 'feDropShadow'].map(n => [n.toLowerCase(), n]));
export const tagOf = el => CAMEL[el.localName] || el.localName;
export const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function serialize(el) {
  if (el.nodeType === 3) return esc(el.data);
  if (el.nodeType !== 1) return '';
  const tag = tagOf(el), inner = [...el.childNodes].map(serialize).join('');
  // href alone needs no namespace, which this would have to declare
  const name = a => (a.name === 'xlink:href' ? 'href' : a.name);
  return `<${tag}${[...el.attributes].map(a => ` ${name(a)}="${esc(a.value)}"`).join('')}${inner ? `>${inner}</${tag}>` : '/>'}`;
}

// linkedom's innerHTML does not close <path/>: the next shape would go inside it.
const closed = s => String(s).replace(/<([\w:]+)((?:\s+[\w:-]+(?:="[^"]*"|='[^']*')?)*)\s*\/>/g, '<$1$2></$1>');
function propertyOf(o, name) { while (o && !Object.hasOwn(o, name)) o = Object.getPrototypeOf(o); return Object.getOwnPropertyDescriptor(o, name); }

// linkedom shares its element classes between documents, so the features that
// it lacks go in once, and animate() finds its own page by the document.
const clocks = new WeakMap();
const { Element, SVGElement } = parseHTML('<html></html>').window;
Object.assign(Element.prototype, {
  getBBox() { return bbox(this); },
  getScreenCTM() { return new DOMMatrix(ctm(this)); },
  getBoundingClientRect() { return rect(isOff(this) ? null : through(ctm(this), boxOf(this))); },
  getTotalLength() { return pathLength(this); },
  animate(frames, o) { return clocks.get(this.ownerDocument)(this, frames, o); },
});
const html = propertyOf(SVGElement.prototype, 'innerHTML'), insert = Element.prototype.insertAdjacentHTML;
// Only the sheet's svg is asked for it, and its paper is as wide as the sheet.
Object.defineProperty(Element.prototype, 'clientWidth', { configurable: true, get() { return num(this.ownerDocument.getElementById('paper'), 'width'); } });
Object.defineProperty(Element.prototype, 'innerHTML', { ...html, configurable: true, set(v) { html.set.call(this, closed(v)); } });
Element.prototype.insertAdjacentHTML = function (where, v) { insert.call(this, where, closed(v)); };

const nextTurn = () => new Promise(r => setImmediate(r));

// frame: how many ms apart the page's animation frames are. The kit ends a move
// 50 ms after its time, frame or no frame, so a timer that waited a while gets
// a frame just before it: the last step of a move is never lost.
// The page's scripts run with the rights of this process: open only pages that
// you built or trust.
export async function openPage(file, hash = {}, { frame = 40 } = {}) {
  const { window: win, document } = parseHTML(fs.readFileSync(file, 'utf8'));
  let now = 0, last = 0, ids = 0, rafs = new Map();
  const timers = new Map(), listeners = {}, anims = new Set();
  // linkedom's events stop at the document, so it takes the listeners that a page puts on its window.
  const listen = (type, fn, o) => (/^(error|unhandledrejection)$/.test(type) ? (listeners[type] ??= []).push(fn) : document.addEventListener(type, fn, o));
  const emit = (type, e) => { for (const fn of listeners[type] || []) fn(e); };
  const guard = fn => { try { fn(); } catch (error) { emit('error', { error }); } };
  // At least 1 ms, or a page that waits on 0 ms timers would stop the clock.
  const delay = ms => Math.max(1, +ms || 0);
  const setTimer = (fn, ms) => { timers.set(++ids, { fn, at: now + delay(ms), wait: delay(ms) }); return ids; };
  const setRepeat = (fn, ms) => { timers.set(++ids, { fn, at: now + delay(ms), every: delay(ms) }); return ids; };
  const clearTimer = id => { timers.delete(id); };

  const location = { hash: '#' + Object.entries(hash).filter(([, v]) => v !== null && v !== undefined).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&') };

  clocks.set(document, (el, frames, o) => {
    const a = { el, frames, delay: 0, fill: 'none', easing: 'linear', ...o, start: now, onfinish: null, cancel() { anims.delete(a); clearTimer(a.timer); } };
    a.timer = setTimer(() => { if (a.fill === 'none' || a.fill === 'backwards') anims.delete(a); if (a.onfinish) a.onfinish(); }, a.delay + a.duration);
    anims.add(a);
    return a;
  });
  const create = document.createElement.bind(document);
  document.createElement = (tag, ...rest) => (tag === 'canvas' ? createCanvas(1, 1) : create(tag, ...rest));
  document.fonts = Object.assign(new Set(FONTS.map(f => ({ family: f.fam, status: 'loaded' }))), { ready: Promise.resolve(), load: async () => [1], check: () => true });

  const box = {
    document, location, Path2D, DOMPoint,
    MutationObserver: win.MutationObserver, CustomEvent: win.CustomEvent, Event: win.Event,
    XMLSerializer: class { serializeToString(el) { return serialize(el); } },
    CSS: { escape: s => String(s).replace(/[^\w\u0080-\uffff-]/g, c => '\\' + c) },
    console: { log() {}, warn() {}, error() {} },
    performance: { now: () => now }, setTimeout: setTimer, clearTimeout: clearTimer, setInterval: setRepeat, clearInterval: clearTimer,
    requestAnimationFrame: fn => { rafs.set(++ids, fn); return ids; }, cancelAnimationFrame: id => { rafs.delete(id); },
    history: { replaceState: (a, b, url) => { location.hash = url; } }, addEventListener: listen,
  };
  box.window = box;
  const rejected = error => emit('unhandledrejection', { reason: error });
  process.on('unhandledRejection', rejected);
  const page = {
    document, anims, window: box,
    get now() { return now; },
    get error() { return document.body.dataset.error ? document.getElementById('error').textContent : null; },
    text: id => document.getElementById(id)?.textContent ?? null,
    // Runs the clock on by ms, or until done() is true.
    async run(ms, done = () => false) {
      const end = now + ms;
      while (!done()) {
        let id = null, at = rafs.size ? (Math.floor(now / frame + 1e-6) + 1) * frame : Infinity;
        for (const [k, t] of timers) if (t.at < at || (t.at === at && id === null)) { id = k; at = t.at; }
        if (at > end + 1e-6) { now = end; return done(); }
        now = Math.max(now, at);
        if (id !== null && timers.get(id).wait > 100 && rafs.size && last < now) id = null;
        if (id !== null) { const t = timers.get(id); if (t.every) t.at = now + t.every; else timers.delete(id); guard(t.fn); }
        else { last = now; const due = rafs; rafs = new Map(); for (const fn of due.values()) guard(() => fn(now)); }
        await nextTurn();
      }
      return true;
    },
    // Runs until the shell says the sheet is ready.
    async ready(ms) {
      const ok = await page.run(ms, () => document.body.dataset.ready === '1' || !!document.body.dataset.error);
      if (page.error) throw new Error(`error: ${page.error}`);
      if (!ok) throw new Error('page not ready');
      return page;
    },
    close() { process.off('unhandledRejection', rejected); },
  };
  // One function round all the scripts, not a vm context: there every Math and
  // String is looked up in the sandbox, and a sheet draws several times slower.
  const code = [...document.querySelectorAll('script')].map(s => s.textContent).join('\n;');
  try { new Function(...Object.keys(box), code)(...Object.values(box)); } catch (e) { page.close(); throw new Error(`error: ${e.message}`); }
  document.dispatchEvent(new win.Event('DOMContentLoaded'));
  await nextTurn();
  return page;
}
