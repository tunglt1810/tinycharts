// The checkout's rules. Run with bun to write flowchart-tech.json.
import { fileURLToPath } from 'node:url';
import { check, sheetOf, writeResult } from '../build/check-lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const { LOGIC } = sheetOf(HERE + 'flowchart-tech.js');

const ORDER = ['created', 'emailed', 'picking', 'shipped', 'delivered'];

export const result = check({
  mmd: HERE + 'flowchart-tech.mmd',
  ...LOGIC,
  rules: [
    { rule: 'No order before a checked address and the money', says: 'An order exists only after the address passed and the card passed 3-D Secure.', holds: s => !ORDER.includes(s.at) || (s.addrOk && s.paid) },
    { rule: 'No order without stock held', says: 'Redis holds a unit for every order, so nobody sells the same box twice.', holds: s => !ORDER.includes(s.at) || s.held },
    { rule: 'A guest order meets a person first', says: 'A guest checkout has a high fraud score, so a person looks at it before the order.', holds: s => !ORDER.includes(s.at) || !s.guest || s.reviewed },
  ],
  mutants: { 'valid address': true, 'card accepted': true, '3DS passed': true, 'low risk': true, 'in stock': true, 'tries left': true },
});

if (process.argv[1] === fileURLToPath(import.meta.url)) writeResult(HERE + 'flowchart-tech.json', result);
