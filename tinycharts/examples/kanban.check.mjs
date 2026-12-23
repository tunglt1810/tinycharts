// The tailor's rules. Run with bun to write kanban.json.
import { fileURLToPath } from 'node:url';
import { check, sheetOf, writeResult } from '../build/check-lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const { LOGIC, LIMIT, count, mover, allReady } = sheetOf(HERE + 'kanban.js', 'LIMIT', 'count', 'mover', 'allReady');

export const result = check({
  mmd: HERE + 'kanban.mmd',
  ...LOGIC,
  rules: [
    { rule: 'No column over its limit', says: 'One order at the measuring, one at the cutting table, two at the sewing machines, one in the fitting room.', holds: s => [1, 2, 3, 4].every(c => count(s.pos, c) <= LIMIT[c]) },
    { rule: 'Ready means all four', says: 'The shop is all ready only when every order hangs on the rail.', holds: s => s.at !== 'ready' || allReady(s) },
    { rule: 'Held up only when stuck', says: 'The shop says held up only when no order can move on.', holds: s => s.at !== 'held' || mover(s) === undefined },
  ],
  mutants: { 'all ready': true, 'nothing can move': true, 'an order is at the fitting': true },
});

if (process.argv[1] === fileURLToPath(import.meta.url)) writeResult(HERE + 'kanban.json', result);
