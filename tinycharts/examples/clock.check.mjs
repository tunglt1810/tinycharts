// The lighthouse's rules. Run with bun to write clock.json.
import { fileURLToPath } from 'node:url';
import { check, sheetOf, writeResult } from '../build/check-lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const { LOGIC } = sheetOf(HERE + 'clock.js');

export const result = check({
  mmd: HERE + 'clock.mmd',
  ...LOGIC,
  rules: [
    { rule: 'The light burns all night', says: 'From the evening to sunrise the lamp is never dark.', holds: s => !['night', 'sleep', 'watch'].includes(s.at) || s.lit },
    { rule: 'The tank is never overfilled', says: 'The keeper never carries up more oil than the tank holds.', holds: s => s.oil <= 2 },
  ],
  mutants: { 'lamp burns': true, 'tank not full': true },
});

if (process.argv[1] === fileURLToPath(import.meta.url)) writeResult(HERE + 'clock.json', result);
