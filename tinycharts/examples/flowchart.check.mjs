// The tyre's rules. Run with bun to write flowchart.json.
import { fileURLToPath } from 'node:url';
import { check, sheetOf, writeResult } from '../build/check-lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const { LOGIC } = sheetOf(HERE + 'flowchart.js');

export const result = check({
  mmd: HERE + 'flowchart.mmd',
  ...LOGIC,
  rules: [
    { rule: 'Never ride on a flat', says: 'The bike goes back on the road only when the tyre holds air.', holds: s => s.at !== 'riding' || s.air },
    { rule: 'A patch comes from the kit', says: 'Nobody puts on a patch that the kit does not have.', holds: s => s.patches >= 0 },
  ],
  mutants: { 'a patch in the kit': true, 'holds air': true },
});

if (process.argv[1] === fileURLToPath(import.meta.url)) writeResult(HERE + 'flowchart.json', result);
