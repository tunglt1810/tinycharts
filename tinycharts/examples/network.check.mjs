// The phone chain's rules. Run with bun to write network.json.
import { fileURLToPath } from 'node:url';
import { check, sheetOf, writeResult } from '../build/check-lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const { LOGIC, PEOPLE, CALLS, nextRound } = sheetOf(HERE + 'network.js', 'PEOPLE', 'CALLS', 'nextRound');

export const result = check({
  mmd: HERE + 'network.mmd',
  ...LOGIC,
  rules: [
    { rule: 'News runs only along a call', says: 'Everyone who knows is the head, or someone on the list rang them.', holds: s => PEOPLE.every((_, i) => i === 0 || !(s.k & (1 << i)) || CALLS.some(([a, b]) => b === i && s.k & (1 << a))) },
    { rule: 'Off the list, never told', says: 'The new family is not on the chain, so no call reaches them.', holds: s => !(s.k & (1 << 12)) },
    { rule: 'Settled means no one left to ring', says: 'The chain stops only when every knower has rung everyone at home on their list.', holds: s => s.at !== 'settled' || nextRound(s.k, s.away) === 0 },
    { rule: 'A round reaches someone new', says: 'The calls go round only while each round tells at least one more person.', holds: s => s.at !== 'calling' || s.fresh > 0 },
  ],
  mutants: { 'no one new heard': true },
});

if (process.argv[1] === fileURLToPath(import.meta.url)) writeResult(HERE + 'network.json', result);
