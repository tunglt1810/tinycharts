// The household water's rules. Run with bun to write sankey.json.
import { fileURLToPath } from 'node:url';
import { check, sheetOf, writeResult } from '../build/check-lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const { LOGIC, USES, flows, pick } = sheetOf(HERE + 'sankey.js', 'USES', 'flows', 'pick');

const sum = o => Object.values(o).reduce((a, b) => a + b, 0);

export const result = check({
  mmd: HERE + 'sankey.mmd',
  ...LOGIC,
  rules: [
    { rule: 'In equals out', says: 'Every litre from the mains and the barrel comes out in the sewer or the soil. None is lost, none is made.', holds: s => { const f = flows(s); return sum(f.src) === sum(f.out) && sum(f.use) === sum(f.src); } },
    { rule: 'Rain water only for the garden', says: 'The rain barrel is not clean enough to drink or wash in. Its water goes only to the garden.', holds: s => !['shower', 'toilet', 'washer', 'kitchen'].includes(s.at) || !pick(s).barrel },
    { rule: 'Each litre keeps to its band', says: 'A litre goes to the use whose band it is in, and nowhere else.', holds: s => !USES.includes(s.at) || pick(s).use === s.at },
  ],
  mutants: { 'from the barrel': true, 'to the shower': true, 'to the toilet': true, 'to the washer': true, 'to the kitchen': true },
});

if (process.argv[1] === fileURLToPath(import.meta.url)) writeResult(HERE + 'sankey.json', result);
