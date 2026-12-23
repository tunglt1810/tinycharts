// The fruit bowl's rules. Run with bun to write quadrant.json.
import { fileURLToPath } from 'node:url';
import { check, sheetOf, writeResult } from '../build/check-lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const { LOGIC, FRUIT } = sheetOf(HERE + 'quadrant.js', 'FRUIT');

export const result = check({
  mmd: HERE + 'quadrant.mmd',
  ...LOGIC,
  rules: [
    { rule: 'Twelve fruits, no more', says: 'Each pick takes one fruit from the bowl of twelve.', holds: s => s.n <= FRUIT.length },
    { rule: 'Each fruit in one place', says: 'The four places together hold every fruit picked so far, once each.', holds: s => s.q.reduce((a, b) => a + b, 0) === s.n },
    { rule: 'Sorted only when the bowl is empty', says: 'Every fruit has its place only after the twelfth is picked.', holds: s => s.at !== 'sorted' || s.n === FRUIT.length },
  ],
  mutants: { 'last fruit': true },
});

if (process.argv[1] === fileURLToPath(import.meta.url)) writeResult(HERE + 'quadrant.json', result);
