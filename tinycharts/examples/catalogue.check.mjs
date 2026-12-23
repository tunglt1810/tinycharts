// The rules for one jar on the shelf. Run with bun to write catalogue.json.
import { fileURLToPath } from 'node:url';
import { check, sheetOf, writeResult } from '../build/check-lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const { LOGIC, JARS } = sheetOf(HERE + 'catalogue.js', 'JARS');

export const result = check({
  mmd: HERE + 'catalogue.mmd',
  ...LOGIC,
  // the jar that keeps worst
  init: LOGIC.init[JARS.findIndex(([name]) => name === 'apricot, no sugar')],
  rules: [
    { rule: 'Gone off only past its weeks', says: 'A jar goes off only when it has been open longer than its kind keeps.', holds: s => s.at !== 'mouldy' || s.w > s.keep },
    { rule: 'Eaten up only when empty', says: 'A jar is eaten up only after its last spoonful.', holds: s => s.at !== 'finished' || s.left === 0 },
    { rule: 'A sealed jar keeps', says: 'A jar with its lid on does not count the weeks.', holds: s => s.at !== 'sealed' || s.w === 0 },
  ],
  mutants: { 'last spoon': true, 'past its weeks': true },
});

if (process.argv[1] === fileURLToPath(import.meta.url)) writeResult(HERE + 'catalogue.json', result);
