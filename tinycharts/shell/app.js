/* Tinycharts page shell: runs one sheet, its buttons, the camera and the
   hash. Hash: #sheet=<key>&state=<id>&bare=1&audit=1. A page built with a
   gallery shows the grid of sheets when the hash names no sheet. */
(() => {
  const $ = id => document.getElementById(id);
  const hash = new URLSearchParams(location.hash.slice(1));
  const keys = META.map(m => m.key);
  const key = keys.includes(hash.get('sheet')) ? hash.get('sheet') : keys[0];
  const meta = META.find(m => m.key === key), sheet = SHEETS[key];
  const [W, H] = sheet.size;
  const svg = $('sheet'), fx = $('fx');
  const FONTS = ['70px "Young Serif"', '16px Gaegu'];
  const gallery = typeof GALLERY === 'undefined' ? null : GALLERY;
  const fontsLoaded = async () => {
    await document.fonts.ready;
    const loaded = await Promise.all(FONTS.map(f => document.fonts.load(f)));
    return loaded.every(l => l.length) && FONTS.every(f => document.fonts.check(f));
  };
  // A new hash names another page: load it fresh rather than patch this one.
  window.addEventListener('hashchange', () => {
    const h = new URLSearchParams(location.hash.slice(1));
    if ((h.get('sheet') || '') !== (hash.get('sheet') || '')) location.reload();
  });

  if (gallery && !hash.get('sheet')) {
    document.body.classList.add('gallery');
    document.title = 'All charts';
    $('kindName').textContent = 'All charts';
    $('back').hidden = true; $('pager').hidden = true;
    const grid = document.createElement('div');
    grid.id = 'cards';
    for (const g of new Set(gallery.map(e => e.group))) {
      const items = gallery.filter(e => e.group === g);
      const sec = document.createElement('section');
      sec.innerHTML = '<h2></h2><div class="row"></div>';
      sec.querySelector('h2').textContent = g;
      for (const e of items) {
        const a = document.createElement('a');
        a.className = 'card';
        a.href = '#sheet=' + encodeURIComponent(e.key);
        a.innerHTML = '<b></b><small></small>';
        a.querySelector('b').textContent = e.type;
        a.querySelector('small').textContent = e.question;
        sec.querySelector('.row').append(a);
      }
      grid.append(sec);
    }
    $('stage').replaceChildren(grid);
    fontsLoaded().then(ok => { if (ok) document.body.dataset.ready = '1'; });
    return;
  }

  const entry = gallery && gallery.find(e => e.key === key);
  document.body.dataset.sheet = key;
  document.title = entry ? entry.type : meta.name;
  $('kindName').textContent = entry ? entry.type : meta.name;
  $('kindAbout').textContent = entry ? entry.question : sheet.about;
  if (gallery) $('back').href = '#';
  const at = keys.indexOf(key);
  $('pos').textContent = `${at + 1} / ${keys.length}`;
  $('prev').disabled = at === 0;
  $('next').disabled = at === keys.length - 1;
  $('prev').onclick = () => { location.hash = `sheet=${keys[at - 1]}`; };
  $('next').onclick = () => { location.hash = `sheet=${keys[at + 1]}`; };
  $('pager').hidden = keys.length < 2;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  for (const r of ['paper', 'grid']) { $(r).setAttribute('width', W); $(r).setAttribute('height', H); }
  $('frame').style.setProperty('--ratio', `${W} / ${H}`);
  if (hash.get('bare') === '1') {
    document.body.classList.add('bare');
    svg.setAttribute('width', W); svg.setAttribute('height', H);
  }

  // ---- camera: the view box eases toward a target
  let view = [0, 0, W, H], to = view, dur = 0, back = 0, tracked = null, trackW = 0;
  const setView = v => {
    view = v; svg.setAttribute('viewBox', v.map(n => n.toFixed(1)).join(' '));
    if (tracked) $('zoom').querySelector('.pct').textContent = Math.round(W / v[2] * 100) + '%';
    svg.classList.toggle('zoomed', v[2] < W - 1);
    showWhere();
  };
  // A zoomed view cuts off the status lines in the sheet's corner, so a copy
  // of them stays on top of the stage while the view is zoomed.
  function showWhere() {
    const big = document.getElementById('statusBig'), box = $('where');
    box.hidden = view[2] >= W - 1 || !big;
    if (box.hidden) return;
    const small = document.getElementById('statusSmall');
    box.firstChild.textContent = big.textContent;
    box.lastChild.textContent = small ? small.textContent : '';
  }
  const fit = (cx, cy, w) => {
    w = Math.min(W, Math.max(W / 4, w));
    const h = w * H / W;
    return [Math.min(W - w, Math.max(0, cx - w / 2)), Math.min(H - h, Math.max(0, cy - h / 2)), w, h];
  };
  // A bare page is a picture of the sheet: its camera never moves.
  const still = hash.get('bare') === '1' || hash.get('export') === '1';
  // A GIF keeps the whole sheet in view: a moving camera changes every pixel
  // of every frame, and the file grows tenfold.
  const fixed = still || hash.get('gif') === '1';
  const moveTo = (v, ms = 900) => {
    if (fixed) return;
    to = v; dur = ms;
    $('zoom').querySelector('.pct').textContent = Math.round(W / v[2] * 100) + '%';
  };
  // A zoom the reader chose wins over the sheet's camera until they press Fit.
  let manual = false;
  const zoomBy = f => { manual = true; moveTo(fit(to[0] + to[2] / 2, to[1] + to[3] / 2, to[2] / f), 300); };
  $('zoom').addEventListener('click', e => {
    const z = e.target.dataset.z;
    tracked = null;
    if (z === 'in') zoomBy(1.25);
    if (z === 'out') zoomBy(1 / 1.25);
    if (z === 'fit') { manual = false; moveTo([0, 0, W, H], 300); }
  });
  // A press becomes a drag only once it moves a few pixels, so a click that
  // shakes a little still clicks and the sheet's camera keeps following.
  let drag = null;
  svg.addEventListener('pointerdown', e => {
    if (!still && e.button === 0 && to[2] < W - 1) drag = { x: e.clientX, y: e.clientY, v: to.slice(), moved: false };
  });
  addEventListener('pointerup', () => { if (drag && drag.moved) addEventListener('click', e => e.stopPropagation(), { capture: true, once: true }); drag = null; });
  addEventListener('pointermove', e => {
    if (!drag) return;
    if (!e.buttons) { drag = null; return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    const k = drag.v[2] / svg.clientWidth, v = drag.v;
    drag.moved = manual = true; dur = 0; tracked = null; to = fit(v[0] + v[2] / 2 - dx * k, v[1] + v[3] / 2 - dy * k, v[2]);
    setView(to);
  });
  // The view closes a share of the gap to its target each frame, so a target
  // that moves on every frame (a tracked thing) never restarts the ease.
  function camera(dt) {
    if (tracked && !manual) {
      if (!tracked.isConnected) tracked = null;
      else {
        const r = tracked.getBoundingClientRect(), m = svg.getScreenCTM().inverse();
        const c = new DOMPoint(r.x + r.width / 2, r.y + r.height / 2).matrixTransform(m);
        to = fit(c.x, c.y, trackW); dur = dur || 900;
      }
    }
    if (!dur) return;
    const k = 1 - Math.pow(0.01, Math.min(0.05, dt) * 1000 / dur), e = to.map((a, i) => a + (view[i] - a) * (1 - k));
    if (to.every((a, i) => Math.abs(a - e[i]) < 0.3)) { setView(to); if (!tracked) dur = 0; }
    else setView(e);
  }
  let following = false, stateId = null;
  function followTo(id) {
    if (manual) return;
    const el = svg.querySelector(`[data-state="${CSS.escape(id)}"]`);
    if (!el) { console.warn(`follow: no [data-state="${id}"] on the sheet`); return; }
    const b = el.getBBox();
    // keep about one ordinary sheet in view, so the next steps show too
    moveTo(fit(b.x + b.width / 2, b.y + b.height / 2, Math.max(1100, Math.max(b.width, b.height * W / H) * 2.2)));
  }

  // ---- animation lock: a press while busy finishes the running animation first
  // More than one move can run at once (a walk and its dial), so the lock is a set.
  const anims = new Set();

  // ---- clock times in the status lines roll on to the new time, minute by
  // minute, instead of jumping. The status a sheet last drew is read when a
  // redraw replaces the picture: a sheet that redraws on every frame of a
  // move has shown the times on the way already, so only the rest rolls.
  const CLOCK = /(\d{1,2}):(\d{2})/g, seen = {}, rolling = {};
  const statusText = id => { const el = document.getElementById(id); return el ? el.textContent : null; };
  new MutationObserver(() => { for (const id of ['statusBig', 'statusSmall']) seen[id] = statusText(id); showWhere(); })
    .observe($('art'), { childList: true });
  function rollClocks() {
    for (const id of ['statusBig', 'statusSmall']) {
      const now = statusText(id), was = seen[id];
      seen[id] = now;
      if (still || !now || !was || now === was) continue;
      const a = [...was.matchAll(CLOCK)], b = [...now.matchAll(CLOCK)], mins = m => +m[1] * 60 + +m[2];
      if (!b.length || a.length !== b.length || a.every((m, i) => mins(m) === mins(b[i]))) continue;
      const from = a.map(mins), to = b.map(mins), ms = Math.min(900, 350 + Math.max(...to.map((m, i) => Math.abs(m - from[i]))) * 6);
      const fmt = (m, i) => { const h = Math.floor(m / 60) % 24, mm = String(m % 60).padStart(2, '0'); return (b[i][1].length === 2 && h < 10 ? '0' : '') + h + ':' + mm; };
      const token = rolling[id] = {}, t0 = performance.now();
      const step = t => {
        if (rolling[id] !== token) return;
        const el = document.getElementById(id), k = Math.min(1, (t - t0) / ms), e = easeInOut(k);
        if (!el) return;
        let i = 0;
        el.textContent = now.replace(CLOCK, () => { const v = fmt(Math.round(from[i] + (to[i] - from[i]) * e), i); i++; return v; });
        if (k < 1) requestAnimationFrame(step); else el.textContent = now;
        showWhere();
      };
      step(t0);
    }
  }
  // The end of a move can start its next part, so finish those too. A sheet may
  // also restart a move for ever, hence the limit.
  const finishAll = () => { for (let i = 0; i < 20 && anims.size; i++) for (const a of [...anims]) { anims.delete(a); a.finish(); } };
  let nButtons = 0, pressed = null, timer = 0;
  const press = fn => () => {
    finishAll();
    for (const el of fx.querySelectorAll('.refused, .load, .slow, .cases, .queue')) el.remove();
    if ($('sim')) $('sim').hidden = true;
    clearTimeout(back);
    clearTimeout(timer);
    run(fn);
  };
  function run(fn) {
    try { return fn(); } catch (e) { fail(e); }
  }
  function fail(e) {
    console.error(e);
    $('error').hidden = false;
    $('error').textContent = String(e && e.message || e);
    $('status').textContent = String(e && e.message || e);
    document.body.dataset.error = '1';
  }
  // A throw in a move's callback runs after run() has returned.
  addEventListener('error', e => fail(e.error || e.message));
  addEventListener('unhandledrejection', e => fail(e.reason));

  const mc = CHARTS[key] ? machine({ ...CHARTS[key], initialOf: new Map(CHARTS[key].initialOf) }, sheet.logic) : null;
  let shown = null;
  const ctx = {
    say: text => { $('status').textContent = text; },
    hint: text => { $('hint').textContent = text; },
    // a refusal: the reason, and a short shake of the button that was pressed
    no(text) {
      $('status').textContent = text;
      if (!still && pressed && pressed.animate) {
        pressed.animate(['0', '-8px', '8px', '-5px', '5px', '-2px', '0'].map(x => ({ transform: `translateX(${x})` })), { duration: 360, easing: 'ease-out' });
      }
    },
    still,
    button(label, fn) {
      if (++nButtons > 4) throw new Error('At most 4 event buttons');
      const b = document.createElement('button');
      b.textContent = label;
      const go = press(fn);
      b.onclick = () => { pressed = b; go(); };
      $('actions').append(b);
      return b;
    },
    clear() {
      for (const b of [...$('actions').querySelectorAll('button:not(.run):not(.replay):not(.sim):not(.reset)')]) b.remove();
      nButtons = 0;
      fx.innerHTML = '';
    },
    // the statechart decides: where the event leads, or null when it is refused
    fire: (event, from, v) => mc.fire(event, from, v),
    // the states and the data of a story, from the start, one more for each event
    run(events) {
      const steps = [{ at: mc.enter(CHARTS[key].initial), v: sheet.logic.init }];
      for (const e of events) {
        const { at, v } = steps.at(-1), to = mc.fire(e, at, v);
        if (!to) throw new Error(`run: "${e}" is refused at ${at}`);
        steps.push(to);
      }
      return steps;
    },
    state(id, v) {
      shown = { at: id, v };
      rollClocks();
      // a redraw in the same state draws new marks: they must not pop again
      const fresh = id !== stateId;
      stateId = id;
      for (const el of svg.querySelectorAll('[data-state]')) {
        const on = el.dataset.state === id;
        el.classList.toggle('lit', on);
        if (fresh) el.classList.toggle('pop', on);
        // lines, arrow heads and marks with their own transform fade in, not hop
        if (fresh && on && !still) for (const m of el.querySelectorAll(':scope .on > *')) {
          const b = m.getBBox ? m.getBBox() : null;
          if (m.classList.contains('head') || m.hasAttribute('transform') || (b && Math.min(b.width, b.height) < 8 && Math.max(b.width, b.height) > 24)) m.classList.add('flat-in');
        }
      }
      const h = new URLSearchParams(location.hash.slice(1));
      h.set('state', id);
      if (keys.length > 1) h.set('sheet', key);
      history.replaceState(null, '', '#' + h.toString().replace(/%2C/g, ','));
      document.dispatchEvent(new CustomEvent('tc:state', { detail: id }));
      if (following) followTo(id);
    },
    busy: a => { anims.add(a); },
    idle: a => { if (a) anims.delete(a); else anims.clear(); },
    // the camera keeps el in the middle, w sheet pixels wide; track(null)
    // stops and leaves the view where it is
    track(el, w = W / 1.6) { tracked = fixed ? null : el; trackW = w; },
    focus(sx, sy, zoom = 1.7, hold = 0) {
      if (!manual) moveTo(fit(sx, sy, W / zoom));
      clearTimeout(back);
      if (hold) back = setTimeout(() => { if (!manual) moveTo([0, 0, W, H]); }, hold);
    },
    follow(on = true) {
      following = on;
      if (on && stateId) followTo(stateId);
      if (!on && !manual) moveTo([0, 0, W, H]);
    },
    bubble(sx, sy, text) {
      const w = text.length * 9.6 + 28, h = 38, x = sx - w / 2, y = sy - h - 14;
      fx.innerHTML = `<g class="bubble"><path d="M${x + 8} ${y}H${x + w - 8}Q${x + w} ${y} ${x + w} ${y + 8}V${y + h - 8}Q${x + w} ${y + h} ${x + w - 8} ${y + h}H${sx + 7}L${sx} ${y + h + 12}L${sx - 7} ${y + h}H${x + 8}Q${x} ${y + h} ${x} ${y + h - 8}V${y + 8}Q${x} ${y} ${x + 8} ${y}Z" fill="#fffdf6" stroke="#2b2a28" stroke-width="1.3"/><text class="it" x="${sx}" y="${y + 25}" font-size="16" text-anchor="middle" fill="#2b2a28"></text></g>`;
      fx.querySelector('text').textContent = text;
    },
    hop(el) {
      if (el && el.animate) el.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-10px)' }, { transform: 'translateY(0)' }], { duration: 420, easing: 'ease-out' });
    },
  };

  // ---- a real log (make --log): each line fires its event, and a line that the
  // statechart refuses leaves a red mark where it happened
  let steps = null;
  // The "now" marks of a state are hidden or lit, and are not part of its place.
  const boxOf = id => {
    const bs = [...svg.querySelectorAll(`[data-state="${CSS.escape(id)}"] > :not(.on)`)].map(el => el.getBBox());
    if (!bs.length) return null;
    const x = Math.min(...bs.map(b => b.x)), y = Math.min(...bs.map(b => b.y));
    return { x, y, width: Math.max(...bs.map(b => b.x + b.width)) - x, height: Math.max(...bs.map(b => b.y + b.height)) - y };
  };
  const nameOf = id => CHARTS[key].states.find(s => s.id === id).label;
  function refusedMark(s, n) {
    const a = boxOf(s.at), b = s.claims && boxOf(s.claims);
    if (!a) return;
    const x = a.x, y = a.y + a.height;
    let way = '';
    if (b) {
      const right = b.x > a.x + a.width, left = b.x + b.width < a.x, down = b.y > a.y ? 1 : -1;
      const p = [right ? a.x + a.width : a.x, a.y + a.height / 2], q = [left ? b.x + b.width : b.x, b.y + b.height / 2], out = right || left ? 0 : -110;
      way = `<path d="M${p}C${[p[0] + out, p[1] + (out ? 0 : 60 * down)]} ${[q[0] + out, q[1] - (out ? 0 : 60 * down)]} ${q}" fill="none" stroke="#b5483b" stroke-width="4" stroke-dasharray="12 8" stroke-linecap="round"/><circle cx="${q[0]}" cy="${q[1]}" r="6" fill="#b5483b"/>`;
    }
    fx.insertAdjacentHTML('beforeend', `<g class="refused">${way}<circle cx="${x}" cy="${y}" r="17" fill="#b5483b" stroke="#faf6ee" stroke-width="3"/><text class="it" x="${x}" y="${y + 7}" font-size="21" text-anchor="middle" fill="#faf6ee">${n}</text></g>`);
  }
  function replayButton(playSteps) {
    const { lines, events } = LOG_LINES, chart = { ...CHARTS[key], initialOf: new Map(CHARTS[key].initialOf) };
    steps = replay(chart, mc, sheet.logic.init, lines, events);
    const list = document.createElement('ol'), b = document.createElement('button');
    list.id = 'log';
    let n = 0;
    const rows = steps.map(s => {
      const li = document.createElement('li');
      li.innerHTML = '<time></time><b></b><small></small>';
      li.children[0].textContent = s.clock;
      li.children[1].textContent = s.name;
      li.children[2].textContent = s.unknown ? 'not in the map' : s.ok ? nameOf(s.at) : `${++n}. ${s.why}`;
      li.className = s.unknown ? 'unknown' : s.ok ? '' : 'bad';
      list.append(li);
      return { li, n };
    });
    $('side').append(list);
    b.className = 'replay';
    b.textContent = '▶ Replay the log';
    b.onclick = press(() => {
      api.goto(mc.enter(chart.initial));
      playSteps(steps.length, i => {
        const s = steps[i], { li, n } = rows[i];
        for (const r of rows) r.li.classList.toggle('now', r.li === li);
        // scrollIntoView would scroll the whole page too
        list.scrollTop = li.offsetTop - list.offsetTop - list.clientHeight / 2;
        if (s.unknown) return ctx.say(`${s.clock} ${s.name}`);
        if (s.ok) return api.move({ at: s.at, v: s.v }, s.jumped && `The log went on from "${nameOf(s.jumped)}".`);
        refusedMark(s, n);
        ctx.say(`${s.clock} ${s.name}: ${s.why}.`);
      });
    });
    return b;
  }

  // ---- what if: many cases with the times, the odds and the hands of SIM. Each
  // arrow gets as thick as its share of the cases, and the longest queue is red.
  const span = min => (min < 1 ? '< 1 min' : min < 90 ? `${Math.round(min)} min` : min < 2880 ? `${(min / 60).toFixed(1)} h` : `${(min / 1440).toFixed(1)} days`);
  function showLoad(arrows, cases) {
    for (const g of svg.querySelectorAll('.arrow[data-way]')) {
      const id = `${g.dataset.from}>${g.dataset.to}`, n = arrows[id] || 0, pts = g.dataset.way.split(' ').map(p => p.split(',').map(Number));
      let el = [...fx.querySelectorAll('.load')].find(x => x.dataset.id === id);
      if (!el) {
        // the count stands right of an arrow that goes down, over or under one
        // that goes across, and on the lane when the way to the lane is short
        const [a, b, c] = pts, down = a[0] === b[0], back = b[0] < a[0], short = !down && c && Math.abs(b[0] - a[0]) < 40;
        const [x, y] = short ? [b[0], (b[1] + c[1]) / 2 + 5] : down ? [a[0] + 18, (a[1] + b[1]) / 2 - 2] : [(a[0] + b[0]) / 2, a[1] + (back ? 20 : -8)];
        fx.insertAdjacentHTML('beforeend', `<g class="load"><path d="M${pts.join('L')}" fill="none" stroke="#b5483b" stroke-opacity=".32" stroke-linejoin="round"/><text class="it" x="${x}" y="${y}" font-size="16"${down ? '' : ' text-anchor="middle"'} fill="#b5483b" stroke="#faf6ee" stroke-width="4" paint-order="stroke"/></g>`);
        el = fx.lastElementChild;
        el.dataset.id = id;
      }
      el.firstElementChild.style.strokeWidth = n ? 2 + 20 * Math.min(1, n / cases) : 0;
      el.lastElementChild.textContent = n || '';
    }
  }
  function showSlow(r) {
    for (const el of fx.querySelectorAll('.slow, .cases, .queue')) el.remove();
    const b = r.slow && boxOf(r.slow);
    if (b) fx.insertAdjacentHTML('beforeend', `<rect class="slow" x="${b.x - 9}" y="${b.y - 9}" width="${b.width + 18}" height="${b.height + 18}" rx="6" fill="#b5483b" fill-opacity=".16" stroke="#b5483b" stroke-width="5"/>`);
  }
  // Plays a run in 16 s. The time is to scale, but a case crosses each arrow in
  // half a second: to scale, it would be gone in one frame.
  function playRun(r, live, then) {
    const MS = 16000, CROSS = 500, end = r.ended.at(-1).t, ways = {}, arrows = {}, ends = {}, waiting = {};
    for (const g of svg.querySelectorAll('.arrow[data-way]')) {
      const pts = g.dataset.way.split(' ').map(p => p.split(',').map(Number)), far = [0];
      pts.slice(1).forEach((p, i) => far.push(far[i] + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])));
      ways[`${g.dataset.from}>${g.dataset.to}`] = k => {
        const d = k * far.at(-1), i = Math.max(1, far.findIndex(f => f >= d)), u = (d - far[i - 1]) / (far[i] - far[i - 1] || 1);
        return [0, 1].map(n => (pts[i - 1][n] + (pts[i][n] - pts[i - 1][n]) * u).toFixed(1));
      };
    }
    // One path holds all the dots, each a line of no length with a round end.
    fx.insertAdjacentHTML('beforeend', '<path class="cases" fill="none" stroke="#b5483b" stroke-width="9" stroke-linecap="round"/>');
    const dots = fx.lastElementChild, skip = Math.ceil(r.moved.length / 5000), spots = Object.fromEntries(Object.entries(r.states).filter(([, s]) => s.wait > 0).map(([id]) => {
      fx.insertAdjacentHTML('beforeend', '<g class="queue"><path fill="none" stroke="#2b2a28" stroke-width="8" stroke-linecap="round"/><text class="it" font-size="18" text-anchor="end" fill="#b5483b" stroke="#faf6ee" stroke-width="4" paint-order="stroke"/></g>');
      return [id, { el: fx.lastElementChild, b: boxOf(id) }];
    }));
    let i = 0, j = 0, q = 0, tail = 0, over = false;
    const t0 = performance.now();
    const step = now => {
      const t = now / MS * end;
      for (; i < r.moved.length && r.moved[i].t <= t; i++) arrows[r.moved[i].way] = (arrows[r.moved[i].way] || 0) + 1;
      for (; j < r.ended.length && r.ended[j].t <= t; j++) ends[r.ended[j].at] = (ends[r.ended[j].at] || 0) + 1;
      for (; q < r.queued.length && r.queued[q].t <= t; q++) waiting[r.queued[q].at] = (waiting[r.queued[q].at] || 0) + r.queued[q].by;
      while (tail < i && r.moved[tail].t < t - CROSS / MS * end) tail++;
      let d = '';
      for (let k = Math.ceil(tail / skip) * skip; k < i; k += skip) { const w = ways[r.moved[k].way]; if (w) d += `M${w((t - r.moved[k].t) / end * MS / CROSS)}h0`; }
      dots.setAttribute('d', d);
      showLoad(arrows, r.cases);
      // the queue stands under its step, two rows at most, with its number over the step
      for (const [id, { el, b }] of Object.entries(spots)) if (b) {
        const n = waiting[id] || 0, row = Math.floor(b.width / 11);
        el.firstChild.setAttribute('d', Array.from({ length: Math.min(n, 2 * row) }, (_, k) => `M${b.x + 6 + (k % row) * 11} ${b.y + b.height + 10 + Math.floor(k / row) * 11}h0`).join(''));
        el.lastChild.setAttribute('x', b.x + b.width); el.lastChild.setAttribute('y', b.y - 8);
        el.lastChild.textContent = n ? `${n} waiting` : '';
      }
      live(t, ends, waiting);
    };
    const run = { finish() { if (over) return; over = true; anims.delete(run); showLoad(r.arrows, r.cases); showSlow(r); then(); } };
    const frame = () => {
      if (over) return;
      const now = performance.now() - t0;
      if (now >= MS) return run.finish();
      step(now);
      requestAnimationFrame(frame);
    };
    anims.add(run);
    if (still) run.finish(); else frame();
  }
  function simButton() {
    const sim = structuredClone(sheet.sim), chart = { ...CHARTS[key], initialOf: new Map(CHARTS[key].initialOf) }, simulate = simulator(chart, mc, sheet.logic.init, sim);
    const b = document.createElement('button'), box = document.createElement('div'), noun = sim.noun || 'cases', title = `▶ What if: ${sim.cases} ${noun}`;
    b.className = 'sim'; b.textContent = title;
    box.id = 'sim'; box.hidden = true;
    box.innerHTML = '<div class="knobs"></div><div class="result"></div><p class="source"></p>';
    box.lastElementChild.textContent = sim.source;
    const table = rows => box.children[1].replaceChildren(...rows.map(([k, v, bad]) => {
      const p = document.createElement('p');
      p.innerHTML = '<span></span><b></b>';
      p.firstChild.textContent = k; p.lastChild.textContent = v;
      p.classList.toggle('bad', !!bad);
      return p;
    }));
    const report = r => {
      table([
        ...Object.entries(r.ends).sort((x, y) => y[1] - x[1]).map(([id, n]) => [nameOf(id), n]),
        ['half are done in', span(r.half)], ['nine of ten are done in', span(r.most)],
        ...Object.keys(sim.hands || {}).filter(id => r.states[id]).map(id => [`${nameOf(id)}: busy, mean wait`, `${Math.round(r.states[id].busy * 100)}%, ${span(r.states[id].wait / r.states[id].visits)}`, id === r.slow]),
      ]);
      ctx.say(r.slow ? `The longest queue is at "${nameOf(r.slow)}".` : 'No step has a long queue.');
    };
    // While a slider moves, the end result shows at once. When it stops, the run plays.
    const refresh = () => { finishAll(); const r = simulate(sim); showLoad(r.arrows, r.cases); showSlow(r); report(r); };
    const start = () => {
      finishAll();
      const r = simulate(sim), order = Object.keys(r.ends).sort((x, y) => r.ends[y] - r.ends[x]);
      for (const el of fx.querySelectorAll('.slow')) el.remove();
      ctx.say(`${sim.cases} ${noun}…`);
      playRun(r, (t, ends, waiting) => table([
        ['time in the model', span(t)], ...order.map(id => [nameOf(id), ends[id] || 0]),
        ...Object.keys(sim.hands || {}).filter(id => r.states[id]).map(id => [`${nameOf(id)}: waiting now`, waiting[id] || 0, waiting[id] > 9]),
      ]), () => report(r));
    };
    for (const k of sim.knobs || []) {
      const path = k.of.split('.'), last = path.pop(), at = path.reduce((o, p) => o[p], sim), l = document.createElement('label');
      l.innerHTML = '<span></span><b></b><input type="range">';
      const [text, value, input] = l.children, show = () => { value.textContent = at[last] + (k.unit || ''); };
      text.textContent = k.text;
      for (const a of ['min', 'max']) input.setAttribute(a, k[a]);
      input.setAttribute('step', k.step || 1);
      input.setAttribute('value', at[last]);
      input.addEventListener('input', () => run(() => { at[last] = +input.value; show(); refresh(); }));
      input.addEventListener('change', () => run(start));
      show();
      box.firstElementChild.append(l);
    }
    $('status').after(box);
    b.onclick = press(() => {
      api.goto(mc.enter(chart.initial));
      box.hidden = false;
      // the whole sheet, because the flow is on all of it
      if (!manual) moveTo([0, 0, W, H]);
      start();
    });
    return b;
  }

  // ---- run the sheet
  SHEET_W = W; SHEET_H = H;
  let api = null;
  try {
    sheet.draw(7);
    api = sheet.init(ctx);
  } catch (e) { fail(e); }

  if (api) {
    const play = document.createElement('button');
    play.className = 'run';
    play.textContent = '▶ Play all';
    // Each step waits for its moves to end, then holds a moment to be read:
    // a fixed beat cut long moves short and finished them with a jump.
    const playSteps = (n, show) => {
      delete document.body.dataset.played;
      const step = i => {
        // build/gif.mjs stops recording when the story has played to its end
        if (i >= n) { document.body.dataset.played = '1'; return; }
        run(() => show(i));
        const t0 = performance.now();
        const wait = () => {
          if (anims.size && performance.now() - t0 < 20000) { timer = setTimeout(wait, 80); return; }
          timer = setTimeout(() => step(i + 1), 1100);
        };
        timer = setTimeout(wait, 80);
      };
      step(0);
    };
    play.onclick = press(() => { const story = api.story || []; playSteps(story.length, i => api.goto(story[i], true)); });
    const reset = document.createElement('button');
    reset.className = 'reset';
    reset.textContent = '↺ Reset';
    // A sheet keeps its data in its own scope, so only a fresh load is a true reset.
    reset.onclick = () => {
      location.hash = keys.length > 1 ? `sheet=${encodeURIComponent(key)}` : '';
      location.reload();
    };
    $('actions').prepend(play, reset);
    if (typeof LOG_LINES !== 'undefined') play.after(replayButton(playSteps));
    if (sheet.sim) reset.before(simButton());

    const known = new Set([...svg.querySelectorAll('[data-state]')].map(el => el.dataset.state).concat(api.story || []));
    const want = hash.get('state');
    if (want) {
      if (known.has(want)) run(() => api.goto(want));
      else if (hash.get('export') === '1') fail(new Error(`Unknown state: ${want}`));
      else {
        run(() => api.goto((api.story || [])[0]));
        ctx.say(`Unknown state: ${want}`);
      }
    }

    let last = 0;
    const frame = now => {
      camera(last ? (now - last) / 1000 : 0);
      if (api.tick && !still) run(() => api.tick(now / 1000, last ? (now - last) / 1000 : 0));
      last = now;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    if (api.click) svg.addEventListener('click', e => run(() => api.click(e)));
    svg.addEventListener('click', e => {
      const p = e.target.closest?.('.person[data-say]');
      if (!p) return;
      const r = p.getBoundingClientRect(), m = svg.getScreenCTM().inverse();
      const at = new DOMPoint(r.x + r.width / 2, r.y).matrixTransform(m);
      ctx.bubble(at.x, at.y, p.dataset.say);
    });
  }

  // ---- audit: build/audit.mjs drives the sheet through this
  if (api && hash.get('audit') === '1') {
    window.audit = {
      states: [...new Set([...svg.querySelectorAll('[data-state]')].map(el => el.dataset.state).concat(api.story || []))],
      goto: id => run(() => api.goto(id)), finish: () => run(finishAll), busy: () => anims.size > 0,
      now: () => shown, replayed: steps, chart: CHARTS[key], logic: sheet.logic,
    };
  }

  // ---- export: a clean copy of the sheet for export.mjs. Marks of unlit
  // states are dropped, so the file needs no shell CSS to look right.
  function exportSvg() {
    const c = svg.cloneNode(true);
    c.setAttribute('viewBox', `0 0 ${W} ${H}`);
    c.setAttribute('width', W); c.setAttribute('height', H);
    c.removeAttribute('id'); c.removeAttribute('style');
    for (const el of c.querySelectorAll('[data-state]:not(.lit) .on')) el.remove();
    for (const el of c.querySelectorAll('.lit, .peek')) el.classList.remove('lit', 'peek');
    for (const el of c.querySelectorAll('[class=""]')) el.removeAttribute('class');
    const t = document.createElement('textarea');
    t.id = 'svgout';
    t.textContent = new XMLSerializer().serializeToString(c);
    document.body.append(t);
    document.body.dataset.story = JSON.stringify(api ? api.story || [] : []);
  }

  // ---- ready: fonts really loaded, hash state applied
  (async () => {
    if (!await fontsLoaded()) {
      fail(new Error('Fonts did not load'));
      return;
    }
    if (hash.get('export') === '1') exportSvg();
    if (!document.body.dataset.error) document.body.dataset.ready = '1';
  })();
})();
