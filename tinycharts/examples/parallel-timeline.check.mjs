// The school morning's rules. Run with bun to write parallel-timeline.json.
import { fileURLToPath } from 'node:url';
import { check, sheetOf, writeResult } from '../build/check-lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const { LOGIC } = sheetOf(HERE + 'parallel-timeline.js');

export const result = check({
  mmd: HERE + 'parallel-timeline.mmd',
  ...LOGIC,
  rules: [
    { rule: 'One in the bathroom at a time', says: 'Two children are never in the bathroom at once.', holds: s => s.bath <= 1 },
    { rule: 'Nobody goes without the others', says: 'The door opens only when all four have their shoes on.', holds: s => s.at !== 'out' || s.shoes },
  ],
  mutants: { 'all ready': true, 'not snoozed': true },
});

if (process.argv[1] === fileURLToPath(import.meta.url)) writeResult(HERE + 'parallel-timeline.json', result);
