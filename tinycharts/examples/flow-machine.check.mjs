// The sorting line's rules. Run with bun to write flow-machine.json.
import { fileURLToPath } from 'node:url';
import { check, sheetOf, writeResult } from '../build/check-lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const { LOGIC, BALES } = sheetOf(HERE + 'flow-machine.js', 'BALES');

export const result = check({
  mmd: HERE + 'flow-machine.mmd',
  ...LOGIC,
  rules: [
    { rule: 'No dirty bale', says: 'A greasy pizza box spoils a bale of paper. It never goes into the baler.', holds: s => s.at !== 'baled' || !s.dirty },
    { rule: 'Three bales to a lorry', says: `The lorry carries ${BALES} bales. It never takes a fourth.`, holds: s => s.bales <= BALES },
  ],
  mutants: { 'only paper left': true, 'lorry has room': true },
});

if (process.argv[1] === fileURLToPath(import.meta.url)) writeResult(HERE + 'flow-machine.json', result);
