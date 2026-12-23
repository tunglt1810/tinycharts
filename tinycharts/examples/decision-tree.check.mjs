// The plant tree's rules. Run with bun to write decision-tree.json.
import { fileURLToPath } from 'node:url';
import { check, sheetOf, writeResult } from '../build/check-lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const { LOGIC, petSafe } = sheetOf(HERE + 'decision-tree.js', 'petSafe');

export const result = check({
  mmd: HERE + 'decision-tree.mmd',
  ...LOGIC,
  rules: [
    { rule: 'No pet next to a plant that harms it', says: 'A plant that is bad for cats and dogs never stays within reach of one: it goes up on a high shelf.', holds: s => !(s.at === 'potted' && s.pets && !petSafe(s.plant)) },
    { rule: 'One plant for each room', says: 'The flat has three rooms. The tree never picks a fourth plant.', holds: s => s.rooms <= 3 },
  ],
  mutants: { 'plant is pet-safe': true, 'a room is left': true },
});

if (process.argv[1] === fileURLToPath(import.meta.url)) writeResult(HERE + 'decision-tree.json', result);
