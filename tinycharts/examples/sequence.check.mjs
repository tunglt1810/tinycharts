// The passkey sign-in's rules. Run with bun to write sequence.json.
import { fileURLToPath } from 'node:url';
import { check, sheetOf, writeResult } from '../build/check-lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const { LOGIC } = sheetOf(HERE + 'sequence.js');

export const result = check({
  mmd: HERE + 'sequence.mmd',
  ...LOGIC,
  rules: [
    { rule: 'No sign-in without a fresh signature', says: 'Keycloak signs you in only with a signature for the challenge it just sent.', holds: s => s.at !== 'signed_in' || s.sig === s.ch },
    { rule: 'The phone signs only for its owner', says: 'The passkey signs nothing until Face ID knows the face.', holds: s => s.at !== 'signed' || s.face },
  ],
  mutants: { 'face matches': true, 'signature fits': true },
});

if (process.argv[1] === fileURLToPath(import.meta.url)) writeResult(HERE + 'sequence.json', result);
