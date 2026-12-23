// A web shop checkout, as a flowchart: the steps run down the middle, the ways
// it fails sit beside them, and each service stands on its own board.
const ABOUT = 'every step, and where it splits';
// the service boards, and the states they serve
const BOARDS = {
  next: { name: 'Next.js', note: 'the shop pages, and the phone', tint: '#e9e4d4' },
  stripe: { name: 'Stripe', note: 'card, 3-D Secure, fraud score', tint: '#e6e0ec' },
  redis: { name: 'Redis', note: 'stock holds, 15 minutes each', tint: '#f1e1d6' },
  pg: { name: 'PostgreSQL', note: 'orders, and the outbox', tint: '#dee5ec' },
  sendgrid: { name: 'SendGrid', note: 'the confirmation email', tint: '#dfe6ee' },
  warehouse: { name: 'Warehouse', note: 'pick, pack, label', tint: '#ece2cf' },
  doorstep: { name: 'Courier', note: 'van to the door', tint: '#e1e9dc' },
  kafka: { name: 'Kafka', note: 'topic: orders', tint: '#e4e6d2' },
};
const DOES = {
  cart: 'next', identified: 'next', address: 'next', address_bad: 'next', method: 'next', challenge: 'next',
  paying: 'stripe', declined: 'stripe', sca_failed: 'stripe', fraud: 'stripe', review: 'stripe', refunded: 'stripe',
  reserving: 'redis', out_of_stock: 'redis', created: 'pg', cancelled: 'pg',
  emailed: 'sendgrid', picking: 'warehouse', shipped: 'doorstep', delivered: 'doorstep',
};
const F = flowOf(CHART, { boards: BOARDS, does: DOES, words: { 'method>paying': 'next step: pay', 'picking>shipped': 'hand to the courier' } });
const SIZE = F.size;

// Each service answers with one of two events, so the page can show both ways.
// tries: charges on this card; held: a unit is kept for the order
const LOGIC = {
  init: { guest: false, addrOk: false, cardOk: false, tries: 0, paid: false, reviewed: false, stock: 1, held: false, refunded: false },
  guard: {
    'valid address': v => v.addrOk,
    'card accepted': v => v.cardOk,
    'tries left': v => v.tries < 3,
    '3DS passed': v => v.paid,
    'low risk': v => !v.guest,
    'in stock': v => v.held,
  },
  effect: {
    'as guest': v => ({ ...v, guest: true }),
    validate: v => ({ ...v, addrOk: true }),
    'charge card': v => ({ ...v, tries: v.tries + 1, cardOk: true }),
    'the bank declines': v => ({ ...v, tries: v.tries + 1, cardOk: false }),
    'another card': v => ({ ...v, tries: 0, cardOk: false }),
    'answer 3DS': v => ({ ...v, paid: true }),
    // a person takes time: the last unit sells while the order waits
    approve: v => ({ ...v, reviewed: true, stock: v.stock - 1 }),
    reject: v => ({ ...v, reviewed: true, paid: false, refunded: true }),
    'hold stock': v => ({ ...v, held: v.stock > 0 }),
    'the last unit sells': v => ({ ...v, stock: 0 }),
    'cancel order': v => ({ ...v, held: false }),
    refund: v => ({ ...v, paid: false, refunded: true }),
  },
};
// what each name in the log of the shop means here, for make --log
const LOG = {
  time: 'ts', name: 'event',
  events: {
    'session.login': 'sign in', 'session.guest': 'as guest', 'address.entered': 'next step > address',
    'address.valid': 'validate', 'address.rejected': 'a wrong postcode', 'address.corrected': 'fix it', 'shipping.chosen': 'next step > paying',
    'charge.succeeded': 'charge card', 'charge.declined': 'the bank declines', 'charge.retried': 'retry', '3ds.passed': 'answer 3DS', '3ds.failed': '3DS times out',
    'radar.scored': 'score', 'review.approved': 'approve', 'review.rejected': 'reject', 'stock.held': 'hold stock', 'stock.empty': 'the last unit sells',
    'email.sent': 'next step > emailed', 'pick.started': 'next step > picking', 'parcel.handed_over': 'next step > shipped', 'parcel.delivered': 'next step > delivered',
    'order.cancelled': 'cancel order', 'refund.sent': 'refund',
  },
};
// what if: 1000 orders with these numbers, in minutes and in percent
const SIM = {
  cases: 1000, noun: 'orders', every: 3,
  source: 'All numbers are made up. Use the numbers of your own shop.',
  // enough stock: the story shows the last unit, and 1000 orders need more
  init: { stock: 2 },
  time: {
    cart: [1, 10], identified: [0.5, 2], address: [0.5, 3], address_bad: [0.5, 2], method: [0.3, 2], paying: [0.1, 0.5], declined: [0.5, 4],
    challenge: [0.2, 2], sca_failed: [0.5, 3], fraud: 0.1, review: [10, 30], reserving: 0.1, out_of_stock: 1, created: 0.1, emailed: [1, 5],
    picking: [5, 15], shipped: [600, 2400], cancelled: 1,
  },
  odds: {
    cart: { 'as guest': 25 }, address: { 'a wrong postcode': 8 }, paying: { 'the bank declines': 12 }, declined: { 'another card': 30 },
    challenge: { '3DS times out': 5 }, review: { reject: 10 }, reserving: { 'the last unit sells': 2 },
    created: { 'cancel order': 1 }, emailed: { 'cancel order': 1 }, picking: { 'cancel order': 1 },
  },
  hands: { review: 2, picking: 4 },
  knobs: [
    { text: 'guest checkouts', of: 'odds.cart.as guest', min: 0, max: 60, unit: '%' },
    { text: 'cards declined', of: 'odds.paying.the bank declines', min: 0, max: 60, unit: '%' },
    { text: 'fraud reviewers', of: 'hands.review', min: 1, max: 6 },
    { text: 'packers', of: 'hands.picking', min: 1, max: 8 },
    { text: 'minutes between two orders', of: 'every', min: 1, max: 10 },
  ],
};
let AT = 'cart', V = { ...LOGIC.init, trail: [] };

// what each service shows in its pill
function pillOf(k) {
  const g = V.guest, a = AT;
  if (k === 'next') return { cart: 'cart: 2 items, €84', identified: g ? 'guest: email only' : 'signed in as Mai', address: 'checking the address', address_bad: 'postcode not found',
    method: 'standard, 2–3 days', challenge: 'bank app: approve?', paying: 'Pay pressed' }[a] || (['created', 'emailed', 'picking', 'shipped', 'delivered'].includes(a) ? 'thank-you page' : 'waiting');
  if (k === 'stripe') return { paying: `charge, try ${V.tries + 1}`, declined: 'card_declined', sca_failed: '3DS failed', fraud: 'Radar score 12', review: 'Radar score 78: review',
    refunded: 'refund sent', challenge: 'needs 3-D Secure', out_of_stock: 'refund queued', cancelled: 'refund queued' }[a] || (V.paid ? 'paid €84' : 'no charge yet');
  if (k === 'redis') return { reserving: V.stock ? 'SET hold:sku-41' : 'stock 0', out_of_stock: 'no unit to hold', cancelled: 'hold released', refunded: 'no hold' }[a] || (V.held ? 'hold: 1 unit' : `stock ${V.stock}`);
  if (k === 'pg') return { created: 'INSERT order 1043', cancelled: 'order 1043: cancelled' }[a] || (V.held ? 'order 1043' : 'no order');
  if (k === 'kafka') return { created: 'OrderCreated', emailed: 'OrderCreated read', picking: 'OrderCreated read', cancelled: 'OrderCancelled' }[a] || 'quiet';
  if (k === 'sendgrid') return { emailed: '202 accepted' }[a] || (['picking', 'shipped', 'delivered'].includes(a) ? 'delivered to inbox' : 'idle');
  if (k === 'warehouse') return { picking: 'pick list: 1 box' }[a] || (['shipped', 'delivered'].includes(a) ? 'handed over' : 'no pick list');
  return { shipped: 'on the van', delivered: 'signed for' }[a] || 'no parcel';
}

// a box on a shelf, a parcel, a credit card: small flat things on the boards
const parcel = (x, y, z, s = 16, col = PAL.wood) => box(x - s / 2, y - s / 2, z, s, s, s * 0.8, { left: col, top: PAL.sand, marks: false });

const SCENE = {
  next() {
    tech('Next.js', -30, -10, 0);
    phone(50, -50, 0, { label: 'bank' });
    who(40, 50, { shirt: PAL.rose, pants: PAL.navy, hair: 'bun', arm: AT === 'challenge' ? 'hold' : 'out', look: -1, say: 'Two mugs, standard post.' });
  },
  stripe() {
    tech('Stripe', -60, -20, 0);
    devbox(30, -30, 0);
    const cc = [P(-10, 40, 0), P(30, 40, 0), P(30, 64, 0), P(-10, 64, 0)];
    shape(cc, ['declined', 'sca_failed'].includes(AT) ? PAL.rose : PAL.sky, { w: 1 });
    // a person reviews the order: no fixed time, so the sand runs only then
    hourglass(92, -48, 0, { left: AT === 'review' ? 0.6 : 1 });
    who(60, 40, { shirt: PAL.slate, pants: INK, hair: 'short', arm: AT === 'review' ? 'up' : 'hold', look: -1, say: 'A guest, a new card, a far address: I look first.' });
  },
  redis() {
    tech('Redis', -60, -10, 0);
    box(10, -50, 0, 70, 30, 40, { left: PAL.wood, top: PAL.sand, marks: false });
    for (let i = 0; i < 2; i++) parcel(22 + i * 22, -35, 40);
    if (V.stock > 0) group('id="unit"', () => parcel(66, -35, 40, 16, V.held ? PAL.brick : PAL.wood));
    who(50, 40, { shirt: PAL.sage, pants: PAL.bark, hair: 'cap', arm: 'down', look: -1, say: 'A hold lasts 15 minutes, then it lets go.' });
  },
  pg() {
    tech('PostgreSQL', -60, -10, 0);
    devbox(40, -30, 0);
    who(60, 40, { shirt: PAL.mustard, pants: PAL.navy, hair: 'long', arm: AT === 'cancelled' ? 'up' : 'hold', look: -1, say: 'I can cancel it until it ships.' });
  },
  sendgrid() {
    tech('SendGrid', -40, -10, 0);
    box(40, -40, 0, 22, 30, 40, { left: PAL.red, top: PAL.rose, marks: false });
    if (['emailed', 'picking', 'shipped', 'delivered'].includes(AT)) message(60, 30, 2, { col: PAL.leaf });
  },
  warehouse() {
    box(-90, -60, 0, 30, 110, 60, { left: PAL.wood, top: PAL.sand, marks: false });
    for (let i = 0; i < 4; i++) parcel(-75, -45 + i * 26, 60);
    if (['picking'].includes(AT)) parcel(10, 10, 0, 22);
    who(30, -30, { shirt: PAL.mustard, pants: PAL.navy, hair: 'cap', arm: 'hold', look: -1, say: 'Aisle 4, shelf 2: two mugs.' });
    who(60, 40, { shirt: PAL.sky, pants: PAL.slate, hair: 'bob', arm: 'out', look: -1, say: 'Tape, label, onto the cage.' });
  },
  doorstep() {
    gable(-100, -60, 60, 60, 44, 24, { wall: PAL.butter, roof: PAL.brick });
    box(10, -50, 0, 70, 36, 34, { left: PAL.paper, top: PAL.stone, marks: false });
    if (AT === 'delivered') parcel(-20, 0, 0, 20);
    who(40, 30, { shirt: PAL.brick, pants: PAL.navy, hair: 'cap', arm: AT === 'shipped' ? 'hold' : 'down', look: -1, say: 'Parcel for flat 3!' });
    who(-30, 40, { shirt: PAL.rose, pants: PAL.navy, hair: 'bun', arm: AT === 'delivered' ? 'wave' : 'down', look: 1, say: 'That was quick.' });
  },
  kafka() {
    tech('Kafka', -40, -10, 0);
    who(60, 40, { shirt: PAL.leaf, pants: PAL.bark, hair: 'short', arm: 'down', look: -1, say: 'Each event, once per reader.' });
  },
};

function draw(seed) {
  begin(seed);
  const bad = ['address_bad', 'declined', 'sca_failed', 'out_of_stock', 'cancelled'].includes(AT);
  drawFlow(F, { now: AT, trail: V.trail, scene: SCENE, pill: pillOf, bus: 'HTTPS, webhooks and Kafka events', mail: bad ? PAL.rose : AT === 'refunded' ? PAL.mustard : V.paid ? PAL.leaf : PAL.sky });
  title('a flowchart', 'Web shop checkout');
  subtitle('every step from cart to doorstep, every way it fails, and the service that does it');
  status(F.label[AT], `${V.guest ? 'guest checkout' : 'signed in'}, ${V.refunded ? 'money back' : V.paid ? 'paid €84' : 'not paid'}, ${V.held ? '1 unit held' : 'no stock held'}`);
  footnote('Illustrative: one order of two mugs for €84. The 15-minute stock hold, the three card tries and the fraud scores are example values, not Stripe or Redis defaults. SendGrid has no free logo, so it is drawn by name. Logos are trademarks of their owners.', 2400);
  finish();
}

const SAY = {
  identified: 'Signed in: the address book and the saved card come along.',
  address: 'Next.js checks the address against the postcode list.',
  address_bad: 'No such postcode. The form asks again.',
  method: 'Address good. Standard post, 2–3 days.',
  paying: 'Pay: Next.js asks Stripe to charge the card.',
  declined: 'The bank says no: card_declined.',
  challenge: 'The bank wants 3-D Secure: the phone asks Mai to approve.',
  sca_failed: 'No approval in time. 3-D Secure failed: try another card.',
  fraud: 'Paid. Stripe Radar scores the order.',
  review: 'High score: a guest, a new card. A person looks first.',
  reserving: 'Redis holds one unit for 15 minutes.',
  out_of_stock: 'The last unit sold while the order waited. Nothing to hold.',
  created: 'PostgreSQL writes the order and an OrderCreated event.',
  emailed: 'Kafka carries the event to SendGrid: the confirmation email goes out.',
  picking: 'The warehouse reads the same event and picks the mugs.',
  shipped: 'Packed, labelled, on the van.',
  delivered: 'Signed for at the door.',
  cancelled: 'Cancelled before it ships: OrderCancelled, the hold goes.',
  refunded: 'Stripe sends the money back.',
};

function init(ctx) {
  const redraw = () => { draw(5); ctx.state(AT, V); };
  const go = (to, say) => {
    const from = AT, viaKafka = ['sendgrid', 'warehouse', 'doorstep'].includes(DOES[to.at]) && DOES[from] === 'pg';
    ctx.say(say || SAY[to.at] || F.label[to.at] + '.');
    flowWalk(ctx, F, from, to.at, pts => { AT = to.at; V = { ...to.v, trail: [...(AT === 'cart' ? [] : V.trail), ...pts] }; redraw(); }, viaKafka ? ['kafka'] : []);
  };
  ctx.follow(true);

  const NEXT = {
    cart: 'sign in', address: 'validate', address_bad: 'fix it', paying: 'charge card', challenge: 'answer 3DS', sca_failed: 'another card',
    fraud: 'score', review: 'approve', reserving: 'hold stock', out_of_stock: 'refund', cancelled: 'refund',
  };
  const FAIL = { address: 'a wrong postcode', paying: 'the bank declines', challenge: '3DS times out', review: 'reject', reserving: 'the last unit sells' };
  ctx.button('next step', () => {
    if (AT === 'delivered' || AT === 'refunded') return ctx.no('This order is over. Press Reset for a new one.');
    if (AT !== 'declined') return go(ctx.fire(NEXT[AT] || 'next step', AT, V));
    const retry = ctx.fire('retry', AT, V);
    if (retry) return go(retry);
    go(ctx.fire('another card', AT, V), 'Three declines: the shop stops trying this card. Another one, then.');
  });
  ctx.button('as guest', () => {
    const to = ctx.fire('as guest', AT, V);
    if (!to) return ctx.no('Sign in or guest is chosen at the cart.');
    go(to);
  });
  ctx.button('it fails here', () => {
    if (!FAIL[AT]) return ctx.no(AT === 'fraud' ? 'The score decides: a guest goes to a person.' : 'Nothing fails at this step.');
    go(ctx.fire(FAIL[AT], AT, V), AT === 'review' && 'The reviewer rejects it. Stripe refunds the card.');
  });
  ctx.button('cancel order', () => {
    const to = ctx.fire('cancel order', AT, V);
    if (!to) return ctx.no(['shipped', 'delivered'].includes(AT) ? 'The parcel left the warehouse. Too late to cancel: ask for a return.' : 'There is no order yet to cancel.');
    go(to);
  });
  ctx.hint('Press Play all, or next step. Try "it fails here" at the address, the card, 3-D Secure and the stock.');
  redraw();

  // three orders: every answer goes wrong once, a guest meets a reviewer, and one is cancelled
  const n = 'next step', PAY = ['charge card', 'answer 3DS', 'score'];
  const FIRST = ctx.run(['sign in', n, 'a wrong postcode', 'fix it', 'validate', n, 'the bank declines', 'retry', 'charge card', '3DS times out', 'another card', ...PAY, 'hold stock', n, n, n, n]);
  const GUEST = ctx.run(['as guest', n, 'validate', n, ...PAY, 'approve', 'hold stock', 'refund']);
  const CANCELLED = ctx.run(['sign in', n, 'validate', n, ...PAY, 'hold stock', n, 'cancel order', 'refund']);
  const STORY = [...FIRST, ...GUEST, ...CANCELLED.slice(CANCELLED.findIndex(s => s.at === 'created'))];
  let si = -1;
  return {
    goto(id, play) {
      let j = play ? STORY.findIndex((s, k) => k > si && s.at === id) : -1;
      if (j < 0) j = STORY.findIndex(s => s.at === id);
      si = j;
      const to = STORY[j];
      if (play && id !== AT) go(to);
      else { AT = id; V = { ...to.v, trail: id === 'cart' ? [] : V.trail }; ctx.say(SAY[id] || F.label[id] + '.'); redraw(); }
    },
    move: go,
    story: STORY.map(s => s.at),
  };
}
