// The library's rules. Run with bun to write zoom.json.
import { fileURLToPath } from 'node:url';
import { check, sheetOf, writeResult } from '../build/check-lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const { LOGIC } = sheetOf(HERE + 'zoom.js');

const DEPTH = { building: 0, stacks: 1, row: 2, book: 3 };

export const result = check({
  mmd: HERE + 'zoom.mmd',
  ...LOGIC,
  rules: [
    { rule: 'One level at a time', says: 'Zoom in and zoom out move the view one box at a time. The view never skips from the book to the floor or the building.', holds: s => s.depth === DEPTH[s.at] },
    { rule: 'One reader at a time', says: 'The book is lent only when it is on the shelf, never while it is out already.', holds: s => s.loans <= 1 },
    { rule: 'Only a lent book comes back', says: 'Bring it back works only when the book is out.', holds: s => s.loans >= 0 },
  ],
  mutants: { 'looking at the shelf': true, 'looking at the floor': true, 'on the shelf': true, 'lent out': true },
});

if (process.argv[1] === fileURLToPath(import.meta.url)) writeResult(HERE + 'zoom.json', result);
