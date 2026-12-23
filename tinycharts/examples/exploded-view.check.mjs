// The layer cake's rules. Run with bun to write exploded-view.json.
import { fileURLToPath } from 'node:url';
import { check, sheetOf, writeResult } from '../build/check-lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const { LOGIC } = sheetOf(HERE + 'exploded-view.js');

export const result = check({
  mmd: HERE + 'exploded-view.mmd',
  ...LOGIC,
  rules: [
    { rule: 'Each layer goes on a set layer', says: 'A sponge is cold, and jam or cream has set, before the next layer goes on it.', holds: s => !s.slid },
    { rule: 'The icing goes on last', says: 'The icing goes on only when all five layers are on the board and the top one is cold.', holds: s => !s.iced || (s.on === 6 && !s.runny) },
  ],
  mutants: { 'layer below is set': true, 'top is set': true, 'still soft': true },
});

if (process.argv[1] === fileURLToPath(import.meta.url)) writeResult(HERE + 'exploded-view.json', result);
