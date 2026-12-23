// The loaf's rules. Run with bun to write timeline.json.
import { fileURLToPath } from 'node:url';
import { check, sheetOf, writeResult } from '../build/check-lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const { LOGIC } = sheetOf(HERE + 'timeline.js');

export const result = check({
  mmd: HERE + 'timeline.mmd',
  ...LOGIC,
  rules: [
    { rule: 'The dough doubles before it is shaped', says: 'Nobody shapes a loaf from dough that has not risen.', holds: s => s.at !== 'shaping' || s.doubled },
    { rule: 'No slice while it is hot', says: 'The bread is cut only after an hour on the rack.', holds: s => !s.cutHot },
  ],
  mutants: { doubled: true, cool: true },
});

if (process.argv[1] === fileURLToPath(import.meta.url)) writeResult(HERE + 'timeline.json', result);
