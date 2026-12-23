// The bike or bus rules. Run with bun to write break-even.json.
import { fileURLToPath } from 'node:url';
import { check, sheetOf, writeResult } from '../build/check-lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const { LOGIC, BIKE, FARE, EVEN } = sheetOf(HERE + 'break-even.js', 'BIKE', 'FARE', 'EVEN');

export const result = check({
  mmd: HERE + 'break-even.mmd',
  ...LOGIC,
  rules: [
    { rule: 'The bus is cheaper only below 48 rides', says: 'While the bus is cheaper, the fares so far are under the £120 bike.', holds: s => s.at !== 'bus' || s.n * FARE < BIKE },
    { rule: 'Even only at 48 rides', says: 'The bike has paid for itself exactly when 48 fares make £120.', holds: s => s.at !== 'even' || s.n === EVEN },
    { rule: 'The bike wins only past 48 rides', says: 'The bike is cheaper only once the fares would pass £120.', holds: s => s.at !== 'bike' || s.n > EVEN },
  ],
  mutants: { 'past the break-even': true, 'at the break-even': true },
});

if (process.argv[1] === fileURLToPath(import.meta.url)) writeResult(HERE + 'break-even.json', result);
