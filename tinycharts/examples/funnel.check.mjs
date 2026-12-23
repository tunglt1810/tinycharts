// The bean packet's rules. Run with bun to write funnel.json.
import { fileURLToPath } from 'node:url';
import { check, sheetOf, writeResult } from '../build/check-lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const { LOGIC, SEEDS } = sheetOf(HERE + 'funnel.js', 'SEEDS');

export const result = check({
  mmd: HERE + 'funnel.mmd',
  ...LOGIC,
  rules: [
    { rule: 'Every seed is counted', says: `The plants still growing and the ones on the compost always add up to the ${SEEDS} seeds in the packet.`, holds: s => s.n + s.lost === SEEDS && s.n >= 0 },
    { rule: 'No picking from a bare bed', says: 'The basket fills only when at least one plant is left.', holds: s => s.at !== 'harvest' || s.n > 0 },
  ],
  mutants: { 'some plants left': true, 'plants in the bed': true },
});

if (process.argv[1] === fileURLToPath(import.meta.url)) writeResult(HERE + 'funnel.json', result);
