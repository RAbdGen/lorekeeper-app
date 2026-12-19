/**
 * Validates the index of official options: `npm run check:index` (Node >= 22.18, no other tool).
 * Exit code 1 when a rule is broken, 0 otherwise (warnings are printed, they do not fail the run).
 * The rules are in `src/data/officialIndexCheck.ts`; the file is `src/data/official-index.json`.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { OFFICIAL_BOOKS } from '../../src/data/officialBooks.ts';
import { checkOfficialIndex } from '../../src/data/officialIndexCheck.ts';
import type { SrdOriginsFile } from '../../src/data/origins.ts';
import { CLASS_IDS } from '../../src/rules/classes.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (file: string): unknown => JSON.parse(readFileSync(join(ROOT, 'src', 'data', file), 'utf8'));

let raw: unknown;
try {
  raw = read('official-index.json');
} catch (error) {
  console.error(`official-index.json: ${(error as Error).message}`);
  process.exit(1);
}

const { errors, warnings, counts } = checkOfficialIndex(raw, {
  srd: read('srd-origins.json') as SrdOriginsFile,
  classIds: CLASS_IDS,
  knownBooks: Object.keys(OFFICIAL_BOOKS),
});

for (const warning of warnings) console.warn(`warning  ${warning}`);
for (const error of errors) console.error(`error    ${error}`);
console.log(
  `official-index.json: ${counts.entries} entries, ${counts.digests} digests ` +
    `(${counts.indexDigests} of the index, ${counts.srdDigests} of the SRD), ${warnings.length} warning(s), ${errors.length} error(s)`,
);
process.exit(errors.length > 0 ? 1 : 0);
